<?php

use App\Exceptions\MailDeliveryException;
use App\Models\AdministratorLoginChallenge;
use App\Models\EmailVerificationCode;
use App\Models\User;
use App\Notifications\AdminLoginOtp;
use App\Notifications\EmailVerificationCodeNotification;
use App\Notifications\QueuedResetPassword;
use App\Queue\Middleware\EnsureCredentialMailDelivery;
use App\Support\Mail\IdempotentResendEmailService;
use App\Support\Mail\MailFailureClassifier;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Pipeline\Pipeline;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Resend\Contracts\Transporter;
use Resend\Exceptions\ErrorException;
use Resend\ValueObjects\ApiKey;
use Resend\ValueObjects\Transporter\BaseUri;
use Resend\ValueObjects\Transporter\Headers;
use Resend\ValueObjects\Transporter\Payload;
use Symfony\Component\Mailer\Exception\TransportException;

uses(RefreshDatabase::class);

it('encrypts credential notifications and assigns bounded mail queue behavior', function () {
    $user = User::factory()->create(['email_verified_at' => null]);
    $verification = new EmailVerificationCodeNotification('123456');

    expect($verification)->toBeInstanceOf(ShouldBeEncrypted::class)
        ->and($verification->tries)->toBe(4)
        ->and($verification->timeout)->toBe(20)
        ->and($verification->afterCommit)->toBeTrue()
        ->and($verification->queue)->toBe('mail')
        ->and($verification->backoff())->each->toBeInt()
        ->and((new SendQueuedNotifications($user, $verification))->shouldBeEncrypted)->toBeTrue();
});

it('stores no verification code or recipient address in database queue payloads', function () {
    config()->set('queue.default', 'database');
    $user = User::factory()->create(['email' => 'queue-private@example.test', 'email_verified_at' => null]);
    $user->notify(new EmailVerificationCodeNotification('654321'));

    $payload = (string) DB::table('jobs')->value('payload');

    expect($payload)->not->toBe('')
        ->and($payload)->not->toContain('654321', 'queue-private@example.test');
});

it('queues verification mail for shopper and Store Owner registration', function (string $endpoint, string $role) {
    Http::fake(['api.pwnedpasswords.com/*' => Http::response('', 200)]);
    Notification::fake();
    $email = $role.'-mail@example.test';

    $this->postJson($endpoint, [
        'first_name' => 'Mail',
        'last_name' => 'Test',
        'email' => $email,
        'mobile_number' => $role === 'shopper' ? '09171112231' : '09171112232',
        'password' => 'AbotSari2026Unique',
        'password_confirmation' => 'AbotSari2026Unique',
        'device_name' => 'Android',
    ])->assertCreated()->assertJsonPath('data.role', $role);

    Notification::assertSentTo(User::where('email', $email)->firstOrFail(), EmailVerificationCodeNotification::class);
})->with([
    'shopper' => ['/api/v1/auth/shoppers/register', 'shopper'],
    'store owner' => ['/api/v1/auth/store-owners/register', 'store_owner'],
]);

it('invalidates obsolete verification deliveries and stops after verification', function () {
    $user = User::factory()->create(['email_verified_at' => null]);
    EmailVerificationCode::factory()->for($user)->create([
        'code_hash' => Hash::make('111111'),
        'attempts' => 0,
        'expires_at' => now()->addMinutes(15),
    ]);
    $old = new EmailVerificationCodeNotification('111111');
    $current = new EmailVerificationCodeNotification('222222');

    $user->emailVerificationCode()->update(['code_hash' => Hash::make('222222')]);

    expect($old->shouldSend($user, 'mail'))->toBeFalse()
        ->and($current->shouldSend($user, 'mail'))->toBeTrue();

    $user->update(['email_verified_at' => now()]);
    expect($current->shouldSend($user->fresh(), 'mail'))->toBeFalse();
});

it('queues password resets without changing enumeration-safe responses and rejects used tokens', function () {
    Notification::fake();
    $user = User::factory()->create(['is_active' => true]);

    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'absent@example.test'])->assertAccepted();

    Notification::assertSentTo($user, QueuedResetPassword::class, function (QueuedResetPassword $notification) use ($user): bool {
        expect($notification)->toBeInstanceOf(ShouldBeEncrypted::class)
            ->and($notification->shouldSend($user, 'mail'))->toBeTrue();

        Password::broker()->deleteToken($user);

        return $notification->shouldSend($user, 'mail') === false;
    });
});

it('expires reset tokens and permits one successful reset only', function () {
    Http::fake(['api.pwnedpasswords.com/*' => Http::response('', 200)]);
    Notification::fake();
    $user = User::factory()->create(['is_active' => true]);
    $token = null;
    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();
    Notification::assertSentTo($user, QueuedResetPassword::class, function (QueuedResetPassword $notification) use (&$token): bool {
        $token = $notification->token;

        return true;
    });

    $payload = [
        'email' => $user->email,
        'token' => $token,
        'password' => 'Replacement2026Unique',
        'password_confirmation' => 'Replacement2026Unique',
    ];
    $this->postJson('/api/v1/auth/reset-password', $payload)->assertOk();
    $this->postJson('/api/v1/auth/reset-password', $payload)->assertUnprocessable();

    Notification::fake();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();
    Notification::assertSentTo($user, QueuedResetPassword::class, function (QueuedResetPassword $notification) use (&$token): bool {
        $token = $notification->token;

        return true;
    });
    $this->travel(61)->minutes();
    $this->postJson('/api/v1/auth/reset-password', [...$payload, 'token' => $token])->assertUnprocessable();
});

it('suppresses expired or consumed administrator OTP deliveries', function () {
    $user = administrator();
    $challenge = AdministratorLoginChallenge::factory()->for($user)->create([
        'code_hash' => Hash::make('123456'),
        'attempts' => 0,
        'expires_at' => now()->addMinutes(10),
        'consumed_at' => null,
    ]);
    $notification = new AdminLoginOtp('123456', $challenge->expires_at->toIso8601String(), $challenge->id);

    expect($notification->shouldSend($user, 'mail'))->toBeTrue();
    $challenge->update(['consumed_at' => now()]);
    expect($notification->shouldSend($user, 'mail'))->toBeFalse();
});

it('classifies provider failures without retaining provider bodies or credentials', function () {
    $classifier = new MailFailureClassifier;
    $secret = 're_secret_key recipient@example.test code=123456 provider-body';

    $rateLimit = $classifier->classify(new ErrorException(['message' => $secret, 'name' => 'rate_limit_exceeded', 'statusCode' => 429]));
    $serverFailure = $classifier->classify(new ErrorException(['message' => $secret, 'name' => 'internal_server_error', 'statusCode' => 503]));
    $terminal = $classifier->classify(new ErrorException(['message' => $secret, 'name' => 'invalid_from_address', 'statusCode' => 422]));
    $wrappedTerminal = $classifier->classify(new TransportException($secret, 0, new ErrorException(['message' => $secret, 'name' => 'invalid_from_address', 'statusCode' => 422])));
    $network = $classifier->classify(new TransportException($secret));

    expect($rateLimit->retryable)->toBeTrue()
        ->and($rateLimit->getMessage())->toBe('mail_provider_rate_limited')
        ->and($serverFailure->retryable)->toBeTrue()
        ->and($serverFailure->getMessage())->toBe('mail_provider_unavailable')
        ->and($terminal->retryable)->toBeFalse()
        ->and($terminal->getMessage())->toBe('mail_provider_rejected')
        ->and($wrappedTerminal->retryable)->toBeFalse()
        ->and($wrappedTerminal->getMessage())->toBe('mail_provider_rejected')
        ->and($network->retryable)->toBeTrue()
        ->and($network->getMessage())->toBe('mail_provider_network_failure')
        ->and($rateLimit->getMessage().$serverFailure->getMessage().$terminal->getMessage().$wrappedTerminal->getMessage().$network->getMessage())->not->toContain($secret, 'recipient@example.test', '123456');
});

it('promotes the opaque delivery header to a Resend idempotency key', function () {
    $transporter = new class implements Transporter
    {
        public ?Payload $payload = null;

        public function request(Payload $payload): array
        {
            $this->payload = $payload;

            return ['id' => 'provider-message-id'];
        }
    };
    $service = new IdempotentResendEmailService($transporter);
    $service->send([
        'from' => 'no-reply@intprog.me',
        'to' => ['approved@example.test'],
        'subject' => 'Test',
        'html' => '<p>Test</p>',
        'headers' => ['X-AbotSari-Delivery-Key' => 'opaque-delivery-key'],
    ]);
    $request = $transporter->payload->toRequest(
        BaseUri::from('api.resend.com'),
        Headers::withAuthorization(ApiKey::from('re_test_only')),
    );

    expect($request->getHeaderLine('Idempotency-Key'))->toBe('opaque-delivery-key')
        ->and((string) $request->getBody())->not->toContain('X-AbotSari-Delivery-Key', 'opaque-delivery-key');
});

it('uses a processing lock and sent marker to suppress duplicate delivery', function () {
    Cache::flush();
    $job = new class
    {
        public array $released = [];

        public array $failed = [];

        public function release(int $delay): void
        {
            $this->released[] = $delay;
        }

        public function fail(Throwable $exception): void
        {
            $this->failed[] = $exception;
        }
    };
    $middleware = EnsureCredentialMailDelivery::class.':opaque-key,'.now()->addMinutes(5)->getTimestamp();
    $calls = 0;

    $run = function () use ($job, $middleware, &$calls): void {
        (new Pipeline(app()))->send($job)->through([$middleware])->then(function () use (&$calls): void {
            $calls++;
        });
    };
    $run();
    $run();

    expect($calls)->toBe(1)->and($job->failed)->toBeEmpty();
});

it('fails terminal provider errors immediately with only a sanitized reason code', function () {
    Cache::flush();
    $job = new class
    {
        public array $failed = [];

        public function release(int $delay): void {}

        public function fail(Throwable $exception): void
        {
            $this->failed[] = $exception;
        }
    };
    $middleware = EnsureCredentialMailDelivery::class.':terminal-key,'.now()->addMinutes(5)->getTimestamp();

    (new Pipeline(app()))->send($job)->through([$middleware])->then(
        fn () => throw new MailDeliveryException('mail_provider_rejected', false),
    );

    expect($job->failed)->toHaveCount(1)
        ->and($job->failed[0]->getMessage())->toBe('mail_delivery_failed');
});

it('serializes queue middleware as scalar parameters and resolves its service through the pipeline', function () {
    $user = User::factory()->unverified()->create();
    $notification = new EmailVerificationCodeNotification('123456');
    $middleware = $notification->middleware($user, 'mail');
    $serialized = serialize(new SendQueuedNotifications($user, $notification));

    expect($middleware)->toHaveCount(1)
        ->and($middleware[0])->toBeString()
        ->and($middleware[0])->toStartWith(EnsureCredentialMailDelivery::class.':')
        ->and($middleware[0])->toMatch('/^'.preg_quote(EnsureCredentialMailDelivery::class, '/').':[0-9a-f-]+,[0-9]+$/')
        ->and($serialized)->not->toContain(MailFailureClassifier::class);
});
