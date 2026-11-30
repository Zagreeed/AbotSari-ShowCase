<?php

use App\Enums\BookingStatus;
use App\Models\Device;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

it('registers a shopper with a profile and returns a token', function () {
    Http::fake(['api.pwnedpasswords.com/*' => function ($request, array $options) {
        expect($options['timeout'])->toBe(3);

        return Http::response('', 200);
    }]);

    $response = $this->postJson('/api/v1/auth/shoppers/register', [
        'first_name' => 'Ana', 'last_name' => 'Santos', 'email' => 'ana@example.test',
        'mobile_number' => '0917 123 4567', 'password' => 'AbotSari2026Unique', 'password_confirmation' => 'AbotSari2026Unique', 'device_name' => 'Ana Android',
    ]);

    $response->assertCreated()->assertJsonPath('data.email', 'ana@example.test')->assertJsonPath('data.mobile_number', '+639171234567')->assertJsonPath('data.role', 'shopper')->assertJsonStructure(['token']);
    $user = User::where('email', 'ana@example.test')->first();
    expect($user->shopperProfile)->not->toBeNull()
        ->and($user->tokens()->first()->name)->toBe('Ana Android');
});

it('creates a walk-in booking with the store fee and supports replay', function () {
    $user = User::factory()->create();
    $user->shopperProfile()->create();
    $store = Store::factory()->create();
    $token = $user->createToken('test')->plainTextToken;
    $payload = ['store_id' => $store->id, 'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash', 'terms_version' => 'v1', 'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'cod_amount' => null, 'deferred_cod_requested' => false]]];

    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'walk-in-replay')->postJson('/api/v1/bookings', $payload);
    $second = $this->withToken($token)->withHeader('Idempotency-Key', 'walk-in-replay')->postJson('/api/v1/bookings', $payload);

    $first->assertCreated()->assertJsonPath('data.status', BookingStatus::Pending->value)->assertJsonPath('data.service_fee', '25.00');
    $second->assertCreated()->assertJsonPath('data.id', $first->json('data.id'));
    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and($store->bookings()->firstOrFail()->bookingCredentials()->count())->toBe(1);
});

it('accepts null COD amounts for non-COD bookings and rejects malformed booleans', function () {
    $user = User::factory()->create();
    $user->shopperProfile()->create();
    $store = Store::factory()->create();
    $token = $user->createToken('test')->plainTextToken;
    $payload = ['store_id' => $store->id, 'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash', 'terms_version' => 'v1', 'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'cod_amount' => null]]];

    $this->withToken($token)->withHeader('Idempotency-Key', 'non-cod-null')->postJson('/api/v1/bookings', $payload)->assertCreated();

    $payload['parcels'][0]['is_cod'] = 'sometimes';
    $this->withToken($token)->withHeader('Idempotency-Key', 'malformed-boolean')->postJson('/api/v1/bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors('parcels.0.is_cod');

    $payload['parcels'][0]['is_cod'] = true;
    unset($payload['parcels'][0]['cod_amount']);
    $this->withToken($token)->withHeader('Idempotency-Key', 'cod-without-amount')->postJson('/api/v1/bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_amount');
});

it('requires calendar dates for the expected arrival window', function () {
    $user = User::factory()->create();
    $user->shopperProfile()->create();
    $store = Store::factory()->create();
    $token = $user->createToken('test')->plainTextToken;
    $payload = ['store_id' => $store->id, 'booking_type' => 'pre_scheduled', 'service_fee_payment_method' => serviceFeeMethodFor($store, 'pre_scheduled'), 'terms_version' => 'v1', 'parcels' => [['expected_from' => now('Asia/Manila')->addDay()->format('Y-m-d\TH:i:sP'), 'expected_until' => now('Asia/Manila')->addDays(2)->toDateString(), 'size_category' => 'small', 'content_category' => 'other', 'is_cod' => false]]];

    $this->withToken($token)->withHeader('Idempotency-Key', 'scheduled-instant')->postJson('/api/v1/bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors('parcels.0.expected_from');

    $payload['parcels'][0]['expected_from'] = now('Asia/Manila')->addDay()->toDateString();
    $this->withToken($token)->withHeader('Idempotency-Key', 'scheduled-dates')->postJson('/api/v1/bookings', $payload)->assertCreated();
});

it('restores a matching soft-deleted device during registration', function () {
    $user = User::factory()->create();
    $token = $user->createToken('test')->plainTextToken;
    $pushToken = 'existing-push-token';
    $device = Device::create(['user_id' => $user->id, 'platform' => 'android', 'push_token' => $pushToken, 'push_token_hash' => hash('sha256', $pushToken), 'label' => 'Old']);
    $device->delete();

    $this->withToken($token)->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => $pushToken, 'label' => 'Restored'])
        ->assertCreated()->assertJsonPath('data.id', $device->id)->assertJsonPath('data.label', 'Restored');

    expect(Device::find($device->id))->not->toBeNull()
        ->and(Device::withTrashed()->find($device->id)->deleted_at)->toBeNull();
});

it('returns business-rule failures in the documented validation envelope', function () {
    $user = User::factory()->create();
    $user->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['current_parcel_count' => 5, 'max_parcel_capacity' => 5]);
    $token = $user->createToken('test')->plainTextToken;

    $this->withToken($token)->withHeader('Idempotency-Key', 'full-store')->postJson('/api/v1/bookings', ['store_id' => $store->id, 'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash', 'terms_version' => 'v1', 'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false]]])
        ->assertUnprocessable()->assertJsonPath('message', 'The selected store has no remaining capacity.')->assertJsonPath('errors.domain.0', 'CAPACITY_EXCEEDED');
});

it('rate limits repeated login attempts', function () {
    foreach (range(1, 6) as $attempt) {
        $this->postJson('/api/v1/auth/login', ['email' => 'missing@example.test', 'password' => 'invalid', 'device_name' => 'test', 'role' => 'shopper'])->assertUnauthorized();
    }

    $this->postJson('/api/v1/auth/login', ['email' => 'missing@example.test', 'password' => 'invalid', 'device_name' => 'test', 'role' => 'shopper'])->assertTooManyRequests();
});
