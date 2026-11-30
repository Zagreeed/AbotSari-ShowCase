<?php

use App\Contracts\FcmAccessTokenProvider;
use App\Enums\PushOutcome;
use App\Exceptions\FcmAuthenticationException;
use App\Models\Booking;
use App\Models\Device;
use App\Models\Notification;
use App\Models\User;
use App\Services\Push\FcmPayloadBuilder;
use App\Services\Push\FcmPushGateway;
use App\Services\Push\FcmResponseClassifier;
use App\Services\Push\GoogleFcmAccessTokenProvider;
use Google\Auth\FetchAuthTokenInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;

uses(RefreshDatabase::class);

beforeEach(function () {
    Http::preventStrayRequests();
    config()->set('services.fcm.project_id', 'abotsari-test');
    config()->set('services.fcm.endpoint', 'https://fcm.googleapis.com');
    config()->set('services.fcm.max_messages_per_minute', 100);
    RateLimiter::clear('fcm:send');
});

it('uses the configured trimmed FCM base endpoint', function () {
    config()->set('services.fcm.endpoint', 'https://fcm.example.test/custom/');
    Http::fake(['https://fcm.example.test/*' => Http::response(['name' => 'projects/x/messages/1'], 200)]);
    [$device, $notification] = fcmFixture();

    expect(fcmGateway()->send($device, $notification)->outcome)->toBe(PushOutcome::Sent);
    Http::assertSent(fn (Request $request): bool => $request->url() === 'https://fcm.example.test/custom/v1/projects/abotsari-test/messages:send');
});

function fcmFixture(string $title = 'Booking accepted', string $message = 'Your booking was accepted.'): array
{
    $user = User::factory()->create();
    $device = Device::create([
        'user_id' => $user->id,
        'platform' => 'android',
        'push_token' => 'device-secret-token',
        'push_token_hash' => hash('sha256', 'device-secret-token'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id,
        'type' => 'booking.accepted',
        'title' => $title,
        'message' => $message,
        'data' => ['booking_id' => 42, 'private_url' => 'https://private.test/file', 'nested' => ['secret' => true]],
    ]);

    return [$device, $notification];
}

function fcmGateway(?FcmAccessTokenProvider $tokens = null): FcmPushGateway
{
    $tokens ??= new class implements FcmAccessTokenProvider
    {
        public function accessToken(): string
        {
            return 'oauth-secret-token';
        }
    };

    return new FcmPushGateway($tokens, new FcmPayloadBuilder, new FcmResponseClassifier);
}

it('sends one exact HTTP v1 request with bounded options and minimal string data', function () {
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['name' => 'projects/x/messages/1'], 200)]);
    [$device, $notification] = fcmFixture();

    $result = fcmGateway()->send($device, $notification);

    expect($result->outcome)->toBe(PushOutcome::Sent);
    Http::assertSentCount(1);
    Http::assertSent(function (Request $request): bool {
        $data = $request['message']['data'];

        return $request->url() === 'https://fcm.googleapis.com/v1/projects/abotsari-test/messages:send'
            && $request->hasHeader('Authorization', 'Bearer oauth-secret-token')
            && $request['message']['token'] === 'device-secret-token'
            && array_keys($data) === ['notification_id', 'type']
            && collect($data)->every(fn (mixed $value): bool => is_string($value))
            && $request['message']['android'] === ['priority' => 'HIGH', 'notification' => ['channel_id' => 'default']];
    });
    expect(config('services.fcm.connect_timeout'))->toBe(3)
        ->and(config('services.fcm.request_timeout'))->toBe(10);
});

it('routes a booking notification with only the booking id as a string', function () {
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['name' => 'projects/x/messages/1'], 200)]);
    [$device, $notification] = fcmFixture();
    $notification->update(['booking_id' => Booking::factory()->create()->id]);

    fcmGateway()->send($device, $notification->fresh());

    Http::assertSent(fn (Request $request): bool => array_keys($request['message']['data']) === ['notification_id', 'type', 'booking_id']
        && $request['message']['data']['booking_id'] === (string) $notification->booking_id);
});

it('uses safe event-aware copy when stored copy contains unsafe content', function (string $unsafe) {
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['name' => 'projects/x/messages/1'], 200)]);
    [$device, $notification] = fcmFixture('Secret update', $unsafe);

    fcmGateway()->send($device, $notification);

    Http::assertSent(fn (Request $request): bool => $request['message']['notification'] === [
        'title' => 'Booking update',
        'body' => 'Open AbotSari to view the latest booking update.',
    ] && ! str_contains(json_encode($request->data()), $unsafe));
})->with([
    'private URL' => 'View https://private.test/file',
    'credential-like value' => 'api_key=super-secret',
    'control character' => "unsafe\x01copy",
]);

it('classifies provider responses without treating generic invalid payloads as invalid devices', function (array $body, int $status, PushOutcome $outcome, string $reason) {
    Http::fake(['https://fcm.googleapis.com/*' => Http::response($body, $status)]);
    [$device, $notification] = fcmFixture();

    $result = fcmGateway()->send($device, $notification);

    expect($result->outcome)->toBe($outcome)->and($result->reasonCode)->toBe($reason);
    Http::assertSentCount(1);
})->with([
    'unregistered' => [[
        'error' => ['status' => 'NOT_FOUND', 'details' => [['@type' => 'type.googleapis.com/google.firebase.fcm.v1.FcmError', 'errorCode' => 'UNREGISTERED']]],
    ], 404, PushOutcome::InvalidDevice, 'device_unregistered'],
    'generic invalid argument' => [['error' => ['status' => 'INVALID_ARGUMENT', 'details' => [['@type' => 'type.googleapis.com/google.rpc.BadRequest']]]], 400, PushOutcome::Terminal, 'invalid_payload'],
    'FCM invalid registration detail' => [['error' => ['status' => 'INVALID_ARGUMENT', 'details' => [['@type' => 'type.googleapis.com/google.firebase.fcm.v1.FcmError', 'errorCode' => 'INVALID_ARGUMENT']]]], 400, PushOutcome::InvalidDevice, 'invalid_registration_token'],
    'sender mismatch' => [['error' => ['status' => 'PERMISSION_DENIED', 'details' => [['@type' => 'type.googleapis.com/google.firebase.fcm.v1.FcmError', 'errorCode' => 'SENDER_ID_MISMATCH']]]], 403, PushOutcome::Terminal, 'sender_id_mismatch'],
    'authentication' => [['error' => ['status' => 'UNAUTHENTICATED']], 401, PushOutcome::Terminal, 'provider_authentication_failed'],
    'permission' => [['error' => ['status' => 'PERMISSION_DENIED']], 403, PushOutcome::Terminal, 'provider_permission_denied'],
    'unavailable' => [['error' => ['status' => 'UNAVAILABLE']], 503, PushOutcome::Retryable, 'provider_unavailable'],
    'malformed success' => [[], 200, PushOutcome::Terminal, 'malformed_provider_response'],
    'unknown' => [['error' => ['status' => 'TEAPOT']], 418, PushOutcome::Terminal, 'provider_request_rejected'],
]);

it('honors retry-after and never immediately retries a provider request', function () {
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['error' => ['status' => 'RESOURCE_EXHAUSTED']], 429, ['Retry-After' => '12'])]);
    [$device, $notification] = fcmFixture();

    $result = fcmGateway()->send($device, $notification);

    expect($result->outcome)->toBe(PushOutcome::Retryable)->and($result->retryAfterSeconds)->toBe(60);
    Http::assertSentCount(1);
});

it('classifies network failures as retryable with one attempted request', function () {
    Http::fake(['https://fcm.googleapis.com/*' => Http::failedConnection('network unavailable')]);
    [$device, $notification] = fcmFixture();

    $result = fcmGateway()->send($device, $notification);

    expect($result->outcome)->toBe(PushOutcome::Retryable)
        ->and($result->reasonCode)->toBe('provider_network_error');
    Http::assertSentCount(1);
});

it('uses at least sixty seconds for missing or HTTP-date retry-after values', function (?string $retryAfter) {
    $headers = $retryAfter === null ? [] : ['Retry-After' => $retryAfter];
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['error' => ['status' => 'RESOURCE_EXHAUSTED']], 429, $headers)]);
    [$device, $notification] = fcmFixture();

    expect(fcmGateway()->send($device, $notification)->retryAfterSeconds)->toBeGreaterThanOrEqual(60);
})->with([
    'missing' => [null],
    'HTTP date' => [now()->addMinutes(2)->toRfc7231String()],
]);

it('defers locally without HTTP once the shared throughput budget is exhausted', function () {
    config()->set('services.fcm.max_messages_per_minute', 1);
    Http::fake(['https://fcm.googleapis.com/*' => Http::response(['name' => 'projects/x/messages/1'], 200)]);
    [$device, $notification] = fcmFixture();

    expect(fcmGateway()->send($device, $notification)->outcome)->toBe(PushOutcome::Sent)
        ->and(fcmGateway()->send($device, $notification)->outcome)->toBe(PushOutcome::Deferred);
    Http::assertSentCount(1);
});

it('translates sanitized authentication failures without sending HTTP', function (bool $retryable, PushOutcome $outcome) {
    $tokens = new class($retryable) implements FcmAccessTokenProvider
    {
        public function __construct(private bool $retryable) {}

        public function accessToken(): string
        {
            throw new FcmAuthenticationException('sanitized_auth_failure', $this->retryable);
        }
    };
    [$device, $notification] = fcmFixture();

    expect(fcmGateway($tokens)->send($device, $notification)->outcome)->toBe($outcome);
    Http::assertNothingSent();
})->with([[true, PushOutcome::Retryable], [false, PushOutcome::Terminal]]);

it('requests only the FCM scope and reuses an unexpired OAuth token in process', function () {
    $credentials = Mockery::mock(FetchAuthTokenInterface::class);
    $credentials->shouldReceive('fetchAuthToken')->once()->with(Mockery::type('callable'))->andReturn(['access_token' => 'secret', 'expires_in' => 3600]);
    $scope = null;
    $provider = new GoogleFcmAccessTokenProvider(3, 10, function (array $scopes) use ($credentials, &$scope): FetchAuthTokenInterface {
        $scope = $scopes;

        return $credentials;
    }, fn (): int => 1000);

    expect($provider->accessToken())->toBe('secret')->and($provider->accessToken())->toBe('secret')
        ->and($scope)->toBe([GoogleFcmAccessTokenProvider::SCOPE]);
});

it('classifies ADC resolution token exchange and missing-token failures', function (Closure $resolver, string $reason, bool $retryable) {
    $provider = new GoogleFcmAccessTokenProvider(3, 10, $resolver);

    try {
        $provider->accessToken();
        $this->fail('Expected authentication failure.');
    } catch (FcmAuthenticationException $exception) {
        expect($exception->reasonCode)->toBe($reason)->and($exception->retryable)->toBe($retryable)
            ->and($exception->getMessage())->not->toContain('credential-path', 'oauth-secret');
    }
})->with([
    'ADC resolution' => [fn () => throw new RuntimeException('credential-path'), 'adc_unresolvable', false],
    'token exchange' => [function (): FetchAuthTokenInterface {
        $credentials = Mockery::mock(FetchAuthTokenInterface::class);
        $credentials->shouldReceive('fetchAuthToken')->once()->andThrow(new RuntimeException('oauth-secret'));

        return $credentials;
    }, 'oauth_token_unavailable', true],
    'missing access token' => [function (): FetchAuthTokenInterface {
        $credentials = Mockery::mock(FetchAuthTokenInterface::class);
        $credentials->shouldReceive('fetchAuthToken')->once()->andReturn([]);

        return $credentials;
    }, 'oauth_access_token_missing', false],
]);

it('guards the non-delivery auth check with explicit staging confirmation', function () {
    app()->instance(FcmAccessTokenProvider::class, new class implements FcmAccessTokenProvider
    {
        public function accessToken(): string
        {
            return 'must-not-be-printed';
        }
    });

    $this->artisan('fcm:auth-check')->assertFailed()->expectsOutputToContain('fcm_auth_check_staging_confirmation_required');
    $this->artisan('fcm:auth-check', ['--confirm-staging' => true])->assertSuccessful()->expectsOutputToContain('fcm_auth_check_passed')->doesntExpectOutputToContain('must-not-be-printed');
});

it('refuses the auth check in production even with confirmation', function () {
    $original = $this->app['env'];
    $this->app['env'] = 'production';
    try {
        $this->artisan('fcm:auth-check', ['--confirm-staging' => true])
            ->assertFailed()
            ->expectsOutputToContain('fcm_auth_check_refused_production');
    } finally {
        $this->app['env'] = $original;
    }
});
