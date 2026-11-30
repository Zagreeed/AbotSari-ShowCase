<?php

use App\Actions\Credit\SubmitCreditPurchase;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\CreditPlan;
use App\Models\Device;
use App\Models\EmailVerificationCode;
use App\Models\NotificationDelivery;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Notifications\EmailVerificationCodeNotification;
use App\Services\Account\DeviceOwnershipLock;
use App\Services\Auth\EmailVerificationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

it('hard-codes canonical registration roles and gates normal APIs until email verification', function () {
    Http::fake(['api.pwnedpasswords.com/*' => Http::response('', 200)]);
    $payload = [
        'first_name' => 'Ana', 'last_name' => 'Santos', 'email' => 'verify@example.test',
        'mobile_number' => '0917 111 2233', 'password' => 'AbotSari2026Unique',
        'password_confirmation' => 'AbotSari2026Unique', 'device_name' => 'Android',
    ];

    $this->postJson('/api/v1/auth/shoppers/register', $payload + ['role' => 'store_owner'])
        ->assertUnprocessable()->assertJsonValidationErrors('role');
    $registered = $this->postJson('/api/v1/auth/shoppers/register', $payload)
        ->assertCreated()->assertJsonPath('data.role', 'shopper');
    $token = $registered->json('token');
    $user = User::where('email', $payload['email'])->firstOrFail();
    expect($user->email_verified_at)->toBeNull();

    $this->withToken($token)->getJson('/api/v1/me')->assertOk();
    $this->withToken($token)->getJson('/api/v1/stores')
        ->assertForbidden()->assertJsonPath('errors.domain.0', 'EMAIL_VERIFICATION_REQUIRED');

    EmailVerificationCode::updateOrCreate(['user_id' => $user->id], [
        'code_hash' => Hash::make('123456'), 'attempts' => 0, 'expires_at' => now()->addMinutes(15),
    ]);
    $this->withToken($token)->postJson('/api/v1/auth/verify-contact', ['code' => '123456'])
        ->assertOk()->assertJsonPath('data.email_verified', true);
    $this->withToken($token)->getJson('/api/v1/stores')->assertOk();
});

it('supports logout-all enumeration-safe reset liveness and protected admin routes', function () {
    $user = User::factory()->create();
    $first = $user->createToken('first')->plainTextToken;
    $user->createToken('second');

    $this->withToken($first)->postJson('/api/v1/auth/logout-all')->assertOk();
    expect($user->tokens()->count())->toBe(0);

    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertAccepted();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'missing@example.test'])->assertAccepted();
    $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['status' => 'ok']);
    $this->getJson('/api/v1/admin/stores')->assertForbidden();
});

it('registers and removes owned devices while revoking the linked access token', function () {
    $user = User::factory()->create();
    $token = $user->createToken('device-session')->plainTextToken;

    $deviceId = $this->withToken($token)->postJson('/api/v1/devices', [
        'platform' => 'android', 'push_token' => 'push-token-123', 'label' => 'Phone',
    ])->assertCreated()->json('data.id');
    $other = User::factory()->create();
    $this->withToken(bookingActor($other))->deleteJson("/api/v1/devices/{$deviceId}")->assertNotFound();
    app('auth')->forgetGuards();
    $this->withToken($token)->deleteJson("/api/v1/devices/{$deviceId}")->assertOk();

    expect(Device::withTrashed()->find($deviceId)->revoked_at)->not->toBeNull()
        ->and($user->tokens()->count())->toBe(0);
});

it('revokes the session device on logout and every device on logout-all', function () {
    $user = User::factory()->create();
    $phoneToken = $user->createToken('phone')->plainTextToken;
    $tabletToken = $user->createToken('tablet')->plainTextToken;
    $phone = $this->withToken($phoneToken)->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => 'phone-push'])->json('data.id');
    app('auth')->forgetGuards();
    $tablet = $this->withToken($tabletToken)->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => 'tablet-push'])->json('data.id');
    app('auth')->forgetGuards();

    $this->withToken($phoneToken)->postJson('/api/v1/auth/logout')->assertOk();

    expect(Device::find($phone)->revoked_at)->not->toBeNull()
        ->and(Device::find($tablet)->revoked_at)->toBeNull();

    app('auth')->forgetGuards();
    $this->withToken($tabletToken)->postJson('/api/v1/auth/logout-all')->assertOk();

    expect(Device::find($tablet)->revoked_at)->not->toBeNull();
});

it('rolls back device registration when audit persistence fails', function () {
    $user = User::factory()->create();
    $token = $user->createToken('device-session')->plainTextToken;
    AuditLog::creating(function (AuditLog $audit): void {
        if ($audit->action === 'device.registered') {
            throw new RuntimeException('Forced audit failure.');
        }
    });

    $this->withToken($token)->postJson('/api/v1/devices', [
        'platform' => 'android', 'push_token' => 'rollback-push-token', 'label' => 'Phone',
    ])->assertServerError();

    expect(Device::withTrashed()->where('push_token_hash', hash('sha256', 'rollback-push-token'))->exists())->toBeFalse();
});

it('atomically transfers a known device and revokes its previous linked session without retaining delivery ownership', function () {
    $previous = User::factory()->create();
    $previousPlainToken = $previous->createToken('old-device-session')->plainTextToken;
    $previousToken = $previous->tokens()->firstOrFail();
    $pushToken = 'physical-device-token';
    $device = Device::create([
        'user_id' => $previous->id,
        'personal_access_token_id' => $previousToken->id,
        'platform' => 'android',
        'push_token' => $pushToken,
        'push_token_hash' => hash('sha256', $pushToken),
    ]);
    $notification = App\Models\Notification::create([
        'recipient_user_id' => $previous->id,
        'type' => 'booking.accepted',
        'title' => 'Accepted',
        'message' => 'Accepted.',
    ]);
    $delivery = NotificationDelivery::create([
        'notification_id' => $notification->id,
        'device_id' => $device->id,
        'channel' => 'push',
    ]);
    $next = User::factory()->create();
    $nextToken = $next->createToken('new-device-session')->plainTextToken;

    $this->withToken($nextToken)->postJson('/api/v1/devices', [
        'platform' => 'ios', 'push_token' => $pushToken, 'label' => 'Transferred',
    ])->assertCreated()->assertJsonPath('data.id', $device->id);

    expect($device->fresh()->user_id)->toBe($next->id)
        ->and($device->fresh()->platform)->toBe('ios')
        ->and($device->fresh()->revoked_at)->toBeNull()
        ->and($delivery->fresh()->device_id)->toBeNull()
        ->and($previous->tokens()->whereKey($previousToken->id)->exists())->toBeFalse()
        ->and(AuditLog::query()->where('action', 'device.transferred')->whereJsonContains('metadata->previous_user_id', $previous->id)->exists())->toBeTrue();

    app('auth')->forgetGuards();
    $this->withToken($previousPlainToken)->getJson('/api/v1/me')->assertUnauthorized();
});

it('returns a sanitized conflict when device registration ownership is busy', function () {
    $user = User::factory()->create();
    $token = $user->createToken('device-session')->plainTextToken;
    $pushToken = 'busy-device-token';
    $coordinator = app(DeviceOwnershipLock::class);
    $lock = Cache::lock($coordinator->key(hash('sha256', $pushToken)), $coordinator->leaseSeconds());
    expect($lock->get())->toBeTrue();

    try {
        $this->withToken($token)->postJson('/api/v1/devices', [
            'platform' => 'android', 'push_token' => $pushToken, 'label' => 'Busy Phone',
        ])->assertStatus(409)
            ->assertExactJson([
                'message' => 'Device registration is already in progress.',
                'errors' => ['domain' => ['DEVICE_REGISTRATION_BUSY']],
            ]);
    } finally {
        $lock->release();
    }

    expect(Device::withTrashed()->where('push_token_hash', hash('sha256', $pushToken))->exists())->toBeFalse();
});

it('preserves a Sanctum token while another active device still references it', function (string $operation) {
    $user = User::factory()->create();
    $plainToken = $user->createToken('shared-device-session')->plainTextToken;
    $accessToken = $user->tokens()->firstOrFail();
    $firstToken = 'shared-session-first-'.$operation;
    $first = Device::create([
        'user_id' => $user->id, 'personal_access_token_id' => $accessToken->id, 'platform' => 'android',
        'push_token' => $firstToken, 'push_token_hash' => hash('sha256', $firstToken),
    ]);
    $secondToken = 'shared-session-second-'.$operation;
    Device::create([
        'user_id' => $user->id, 'personal_access_token_id' => $accessToken->id, 'platform' => 'android',
        'push_token' => $secondToken, 'push_token_hash' => hash('sha256', $secondToken),
    ]);

    if ($operation === 'remove') {
        $this->withToken($plainToken)->deleteJson("/api/v1/devices/{$first->id}")->assertOk();
    } else {
        $next = User::factory()->create();
        $this->withToken($next->createToken('next-session')->plainTextToken)->postJson('/api/v1/devices', [
            'platform' => 'ios', 'push_token' => $firstToken, 'label' => 'Transferred',
        ])->assertCreated();
    }

    expect($user->tokens()->whereKey($accessToken->id)->exists())->toBeTrue();
})->with(['remove', 'transfer']);

it('blocks deactivation for active obligations and removes deprecated aliases', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    Booking::factory()->create(['shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id, 'status' => 'active']);
    $token = bookingActor($shopper);

    $this->withToken($token)->postJson('/api/v1/me/deactivate')
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'ACCOUNT_DEACTIVATION_BLOCKED');
    expect(AuditLog::query()->where('action', 'account.deactivation.blocked')->exists())->toBeTrue();
    $this->withToken($token)->getJson('/api/v1/user')->assertNotFound();

    $clear = User::factory()->shopper()->create();
    $clear->shopperProfile()->create();
    $this->withToken(bookingActor($clear))->postJson('/api/v1/me/deactivate')->assertOk();
    expect($clear->fresh()->is_active)->toBeFalse();
});

it('issues queued verification mail only after verification state and audit commit', function () {
    Notification::fake();
    $user = User::factory()->create(['email_verified_at' => null]);

    expect(new EmailVerificationCodeNotification('123456'))->toBeInstanceOf(ShouldQueue::class);

    AuditLog::creating(function (AuditLog $audit): void {
        if ($audit->action === 'account.verification.sent') {
            throw new RuntimeException('Forced verification audit failure.');
        }
    });

    expect(fn () => app(EmailVerificationService::class)->issue($user))->toThrow(RuntimeException::class);
    expect(EmailVerificationCode::query()->where('user_id', $user->id)->exists())->toBeFalse();
    Notification::assertNothingSent();
});

it('rechecks account activity under the shared lock before idempotent obligation writes', function () {
    $store = Store::factory()->create();
    $actor = $store->owner->user;
    $actor->update(['is_active' => false]);
    $plan = CreditPlan::factory()->create(['is_active' => true]);

    expect(fn () => app(SubmitCreditPurchase::class)->handle(
        $actor,
        $store,
        $plan,
        'gcash',
        'GCASH-INACTIVE',
        null,
        'inactive-obligation',
    ))->toThrow(BusinessRuleException::class, 'This account is inactive.');
    expect(StoreCreditPurchase::query()->count())->toBe(0);
});
