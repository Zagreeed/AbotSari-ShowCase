<?php

use App\Models\Device;
use App\Models\EmailVerificationCode;
use App\Models\User;
use App\Notifications\EmailVerificationCodeNotification;
use App\Notifications\QueuedResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

uses(RefreshDatabase::class);

beforeEach(fn () => Http::fake(['api.pwnedpasswords.com/*' => Http::response('', 200)]));

function registration(array $overrides = []): array
{
    return [
        'first_name' => 'Maria', 'last_name' => 'Santos', 'email' => 'maria@example.test',
        'mobile_number' => '0917 123 4567', 'password' => 'Sari2026Store',
        'password_confirmation' => 'Sari2026Store', 'device_name' => 'AbotSari android', ...$overrides,
    ];
}

function verificationCode(User $user, array $overrides = []): void
{
    EmailVerificationCode::updateOrCreate(['user_id' => $user->id], [
        'code_hash' => Hash::make('123456'), 'attempts' => 0, 'expires_at' => now()->addMinutes(15), ...$overrides,
    ]);
}

it('signs in a shopper or store owner and returns the account with a token', function (string $state, string $role) {
    $user = User::factory()->{$state}()->create();

    $this->postJson('/api/v1/auth/login', ['email' => strtoupper($user->email), 'password' => 'password', 'device_name' => 'AbotSari android', 'role' => $role])
        ->assertOk()->assertJsonPath('data.role', $role)->assertJsonPath('data.email_verified', true)
        ->assertJsonStructure(['data' => ['email', 'role', 'email_verified'], 'token']);
})->with([['shopper', 'shopper'], ['storeOwner', 'store_owner']]);

it('refuses sign in with one non-enumerating 401', function (Closure $setup, string $email, string $password, string $role = 'shopper') {
    $setup();

    $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $password, 'device_name' => 'AbotSari android', 'role' => $role])
        ->assertUnauthorized()->assertJsonPath('message', 'Invalid credentials.')->assertJsonMissingPath('token');
})->with([
    'wrong password' => [fn () => User::factory()->create(['email' => 'a@example.test']), 'a@example.test', 'wrong-password'],
    'unknown email' => [fn () => null, 'nobody@example.test', 'password'],
    'administrator' => [fn () => User::factory()->administrator()->create(['email' => 'a@example.test']), 'a@example.test', 'password'],
    'inactive' => [fn () => User::factory()->create(['email' => 'a@example.test', 'is_active' => false]), 'a@example.test', 'password'],
    'wrong password on the other page' => [fn () => User::factory()->create(['email' => 'a@example.test']), 'a@example.test', 'wrong-password', 'store_owner'],
]);

it('refuses an account signing in through the other role page without issuing a token', function (string $state, string $page) {
    $user = User::factory()->{$state}()->create();

    $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password', 'device_name' => 'AbotSari android', 'role' => $page])
        ->assertForbidden()->assertJsonPath('errors.domain.0', 'ACCOUNT_ROLE_MISMATCH')->assertJsonMissingPath('token');

    expect($user->tokens()->count())->toBe(0);
})->with([['shopper', 'store_owner'], ['storeOwner', 'shopper']]);

it('validates the sign in fields', function () {
    $this->postJson('/api/v1/auth/login', ['email' => 'not-an-email', 'device_name' => 'AbotSari android'])
        ->assertUnprocessable()->assertJsonValidationErrors(['email', 'password', 'role']);
    $this->postJson('/api/v1/auth/login', ['email' => 'a@example.test', 'password' => 'password', 'device_name' => 'AbotSari android', 'role' => 'administrator'])
        ->assertUnprocessable()->assertJsonValidationErrors(['role']);
});

it('registers each actor unverified and sends the verification code', function (string $endpoint, string $role) {
    Notification::fake();

    $response = $this->postJson($endpoint, registration())->assertCreated()
        ->assertJsonPath('data.role', $role)->assertJsonPath('data.email_verified', false)
        ->assertJsonPath('data.name', 'Maria Santos');

    expect($response->json('token'))->toBeString();
    Notification::assertSentTo(User::where('email', 'maria@example.test')->sole(), EmailVerificationCodeNotification::class);
})->with([['/api/v1/auth/shoppers/register', 'shopper'], ['/api/v1/auth/store-owners/register', 'store_owner']]);

it('returns field errors for a taken email or mobile, a weak password, and a mismatch', function (array $payload, string $field) {
    User::factory()->create(['email' => 'taken@example.test', 'mobile_number' => '+639171112233']);

    $this->postJson('/api/v1/auth/store-owners/register', registration($payload))
        ->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    'email taken' => [['email' => 'taken@example.test'], 'email'],
    'mobile taken' => [['mobile_number' => '0917 111 2233'], 'mobile_number'],
    'no number in password' => [['password' => 'onlyletters', 'password_confirmation' => 'onlyletters'], 'password'],
    'too short' => [['password' => 'ab12', 'password_confirmation' => 'ab12'], 'password'],
    'mismatch' => [['password_confirmation' => 'Different2026'], 'password'],
    'missing last name' => [['last_name' => ''], 'last_name'],
]);

it('verifies the email with the right code', function () {
    $user = User::factory()->unverified()->create();
    verificationCode($user);

    $this->actingAs($user)->postJson('/api/v1/auth/verify-contact', ['code' => '123456'])
        ->assertOk()->assertJsonPath('data.email_verified', true);
    expect($user->fresh()->email_verified_at)->not->toBeNull();
});

it('reports wrong, expired, and locked verification codes with their domain codes', function (array $record, string $code, int $status) {
    $user = User::factory()->unverified()->create();
    verificationCode($user, $record);

    $this->actingAs($user)->postJson('/api/v1/auth/verify-contact', ['code' => '654321'])
        ->assertStatus($status)->assertJsonPath('errors.domain.0', $code);
    expect($user->fresh()->email_verified_at)->toBeNull();
})->with([
    'wrong' => [[], 'VERIFICATION_CODE_INVALID', 422],
    'expired' => [['expires_at' => now()->subMinute()], 'VERIFICATION_CODE_EXPIRED', 409],
    'locked' => [['attempts' => 5], 'VERIFICATION_ATTEMPTS_EXCEEDED', 429],
]);

it('only checks the caller\'s own verification code', function () {
    $owner = User::factory()->unverified()->create();
    $other = User::factory()->unverified()->create();
    verificationCode($owner);

    $this->actingAs($other)->postJson('/api/v1/auth/verify-contact', ['code' => '123456'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'VERIFICATION_CODE_EXPIRED');
    expect($owner->fresh()->email_verified_at)->toBeNull();
});

it('validates the verification code shape and needs a session', function () {
    $user = User::factory()->unverified()->create();

    $this->actingAs($user)->postJson('/api/v1/auth/verify-contact', ['code' => '12ab'])
        ->assertUnprocessable()->assertJsonValidationErrors('code');
    auth()->forgetGuards();
    $this->postJson('/api/v1/auth/verify-contact', ['code' => '123456'])->assertUnauthorized();
});

it('resends a fresh code that resets the attempts', function () {
    Notification::fake();
    $user = User::factory()->unverified()->create();
    verificationCode($user, ['attempts' => 5]);

    $this->actingAs($user)->postJson('/api/v1/auth/resend-verification')->assertOk();

    expect(EmailVerificationCode::where('user_id', $user->id)->sole()->attempts)->toBe(0);
    Notification::assertSentTo($user, EmailVerificationCodeNotification::class);
});

it('accepts a reset request for any email and validates its format', function () {
    Notification::fake();
    $user = User::factory()->create();

    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])->assertAccepted();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'not-an-email'])
        ->assertUnprocessable()->assertJsonValidationErrors('email');

    Notification::assertSentToTimes($user, QueuedResetPassword::class, 1);
});

it('links the reset email to the bridge page with the account actor', function () {
    Notification::fake();
    $user = User::factory()->storeOwner()->create(['email' => 'maria+shop@example.test']);
    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();

    Notification::assertSentTo($user, QueuedResetPassword::class, function (QueuedResetPassword $notification) use ($user): bool {
        $url = $notification->toMail($user)->actionUrl;
        $this->get(str_replace(rtrim((string) config('app.url'), '/'), '', $url))->assertOk();

        return str_starts_with($url, rtrim((string) config('app.url'), '/').'/reset-password?token=')
            && str_ends_with($url, '&email=maria%2Bshop%40example.test&actor=store-owner');
    });
});

it('resets the password once and revokes every session', function () {
    $user = User::factory()->create();
    $user->createToken('phone');
    $token = Password::broker()->createToken($user);
    $payload = ['email' => $user->email, 'token' => $token, 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'];

    $this->postJson('/api/v1/auth/reset-password', $payload)->assertOk();

    expect($user->tokens()->count())->toBe(0)->and(Hash::check('NewPass2026', $user->fresh()->password))->toBeTrue();
    $this->postJson('/api/v1/auth/reset-password', $payload)
        ->assertUnprocessable()->assertJsonValidationErrors('email');
});

it('stops pushes to every phone of the account once the password is reset', function () {
    $user = User::factory()->create();
    $other = User::factory()->create();
    $devices = collect([[$user, 'phone'], [$user, 'old-phone'], [$other, 'neighbour']])->map(function (array $entry) {
        [$owner, $name] = $entry;
        $id = $this->withToken($owner->createToken($name)->plainTextToken)
            ->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => "{$name}-push"])->json('data.id');
        app('auth')->forgetGuards();

        return $id;
    });

    $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => Password::broker()->createToken($user), 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'])
        ->assertOk();

    // DispatchNotificationOutbox sends only to devices with no revoked_at.
    expect(Device::find($devices[0])->revoked_at)->not->toBeNull()
        ->and(Device::find($devices[1])->revoked_at)->not->toBeNull()
        ->and(Device::find($devices[2])->revoked_at)->toBeNull()
        ->and($other->tokens()->count())->toBe(1);
});

it('rejects an invalid reset token on the email field', function (Closure $payload) {
    $this->postJson('/api/v1/auth/reset-password', $payload())
        ->assertUnprocessable()->assertJsonValidationErrors('email');
})->with([
    'wrong token' => [fn () => ['email' => User::factory()->create()->email, 'token' => 'nope', 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026']],
    'another user\'s token' => [function () {
        $token = Password::broker()->createToken(User::factory()->create());

        return ['email' => User::factory()->create()->email, 'token' => $token, 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'];
    }],
    'administrator' => [function () {
        $admin = User::factory()->administrator()->create();

        return ['email' => $admin->email, 'token' => Password::broker()->createToken($admin), 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'];
    }],
]);

it('leaves the other account untouched when its token is used for another email', function () {
    $owner = User::factory()->create();
    $victim = User::factory()->create();
    $token = Password::broker()->createToken($owner);

    $this->postJson('/api/v1/auth/reset-password', ['email' => $victim->email, 'token' => $token, 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'])
        ->assertUnprocessable()->assertJsonValidationErrors('email');

    expect(Hash::check('password', $victim->fresh()->password))->toBeTrue();
    $this->postJson('/api/v1/auth/reset-password', ['email' => $owner->email, 'token' => $token, 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'])
        ->assertOk();
});

it('refuses a reset for an inactive account', function () {
    $user = User::factory()->create(['is_active' => false]);

    $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => Password::broker()->createToken($user), 'password' => 'NewPass2026', 'password_confirmation' => 'NewPass2026'])
        ->assertUnprocessable()->assertJsonValidationErrors('email');
    expect(Hash::check('password', $user->fresh()->password))->toBeTrue();
});

it('rejects a reset whose confirmation does not match', function () {
    $user = User::factory()->create();

    $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => Password::broker()->createToken($user), 'password' => 'NewPass2026', 'password_confirmation' => 'Different2026'])
        ->assertUnprocessable()->assertJsonValidationErrors('password');
});

it('enforces the password rule on reset', function () {
    $user = User::factory()->create();

    $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => Password::broker()->createToken($user), 'password' => 'short', 'password_confirmation' => 'short'])
        ->assertUnprocessable()->assertJsonValidationErrors('password');
});

it('hands the reset token to the app from the bridge page', function () {
    $this->get('/reset-password?token=abc%26def&email=maria%2Bshop%40example.test')
        ->assertOk()
        ->assertHeader('Referrer-Policy', 'no-referrer')
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertCookieMissing((string) config('session.cookie'))
        ->assertCookieMissing('XSRF-TOKEN')
        ->assertSee('href="abotsari://reset-password?token=abc%26def&amp;email=maria%2Bshop%40example.test"', false)
        ->assertSee('alt="AbotSari"', false);
});

it('forwards a known actor to the app and drops anything else', function () {
    $this->get('/reset-password?token=t&email=a%40example.test&actor=store-owner')
        ->assertSee('href="abotsari://reset-password?token=t&amp;email=a%40example.test&amp;actor=store-owner"', false);
    $this->get('/reset-password?token=t&email=a%40example.test&actor=administrator')
        ->assertSee('href="abotsari://reset-password?token=t&amp;email=a%40example.test"', false);
});

it('404s a bridge link without a token or a valid email', function (string $query) {
    $this->get('/reset-password'.$query)->assertNotFound();
})->with(['', '?email=a@example.test', '?token=abc&email=nope', '?token[]=a&email=a@example.test']);
