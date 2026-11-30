<?php

use App\Actions\Store\UpdateStoreSettings;
use App\Exceptions\BusinessRuleException;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** A valid full settings replacement; the S-cases override the one field under test. */
function policySettingsPayload(array $overrides = []): array
{
    return [
        'small_parcel_fee' => '25.00',
        'medium_parcel_fee' => '35.00',
        'max_parcel_capacity' => 8,
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '750.00',
        'deferred_cod_premium_rate' => '3.00',
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '5000.00',
        'mixed_cod_funding_enabled' => false,
        'operating_hours' => collect(range(1, 7))->map(fn (int $weekday): array => [
            'weekday' => $weekday, 'is_closed' => false, 'opens_at' => '08:00', 'closes_at' => '18:00',
        ])->all(),
        'payment_methods' => [
            ['method' => 'cash', 'is_enabled' => true],
            ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567'],
            ['method' => 'maya', 'is_enabled' => false],
        ],
        ...$overrides,
    ];
}

it('saves settings inside the policy ranges', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload())
        ->assertOk()
        ->assertJsonPath('data.small_parcel_fee', '25.00')
        ->assertJsonPath('data.medium_parcel_fee', '35.00')
        ->assertJsonPath('data.cod_conversion_rate', '2.00')
        ->assertJsonPath('data.deferred_cod_premium_rate', '3.00');
});

it('S1 rejects a small fee below the policy minimum', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload(['small_parcel_fee' => '18.00']))
        ->assertUnprocessable()->assertJsonValidationErrors('small_parcel_fee');
});

it('S2 rejects a medium fee below the small fee', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload(['small_parcel_fee' => '30.00', 'medium_parcel_fee' => '28.00']))
        ->assertUnprocessable()->assertJsonValidationErrors(['medium_parcel_fee' => 'at least the small parcel fee']);
});

it('S3 rejects a conversion rate above the policy maximum', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload(['cod_conversion_rate' => '6.00']))
        ->assertUnprocessable()->assertJsonValidationErrors('cod_conversion_rate');
});

it('validates rates against the policy minimums only while their feature is enabled', function () {
    PricingPolicy::factory()->create(['conversion_rate_min' => '1.00', 'deferred_premium_rate_min' => '1.00']);
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload(['cod_conversion_rate' => '0.50', 'deferred_cod_premium_rate' => '0.50']))
        ->assertUnprocessable()->assertJsonValidationErrors(['cod_conversion_rate', 'deferred_cod_premium_rate']);
    $this->withToken($token)->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload([
        'deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '0.00',
        'digital_cod_prefunding_enabled' => false, 'cod_conversion_enabled' => false, 'cod_conversion_rate' => '0.00', 'max_digital_cod_amount' => '0.00',
    ]))->assertOk()->assertJsonPath('data.cod_conversion_rate', '0.00')->assertJsonPath('data.deferred_cod_premium_rate', '0.00');
});

it('refuses Deferred COD with a zero limit, which no COD parcel fits', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload(['max_deferred_cod_amount' => '0.00']))
        ->assertUnprocessable()->assertJsonValidationErrors(['max_deferred_cod_amount' => 'positive maximum']);
});

it('follows the ranges of a newer policy version', function () {
    PricingPolicy::factory()->create(['small_fee_min' => '26.00', 'small_fee_default' => '26.00', 'medium_fee_min' => '36.00', 'medium_fee_default' => '36.00']);
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', policySettingsPayload())
        ->assertUnprocessable()->assertJsonValidationErrors(['small_parcel_fee', 'medium_parcel_fee']);
});

it('new stores receive policy fee defaults and zero disabled rates', function () {
    PricingPolicy::factory()->create(['small_fee_default' => '22.00', 'medium_fee_default' => '33.00']);
    $owner = User::factory()->storeOwner()->create();
    $owner->storeOwnerProfile()->create();

    $id = $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'policy-defaults')
        ->postJson('/api/v1/store-owner/store-application', [
            'name' => 'Tindahan', 'address' => '12 Mabini Street', 'barangay' => 'San Roque', 'city' => 'Quezon City',
            'latitude' => 14.6507, 'longitude' => 121.1029,
        ])->assertCreated()->json('data.id');

    $settings = Store::findOrFail($id)->settings;
    expect($settings->small_parcel_fee)->toBe('22.00')
        ->and($settings->medium_parcel_fee)->toBe('33.00')
        ->and($settings->cod_conversion_enabled)->toBeFalse()
        ->and($settings->cod_conversion_rate)->toBe('0.00')
        ->and($settings->deferred_cod_enabled)->toBeFalse()
        ->and($settings->deferred_cod_premium_rate)->toBe('0.00');
});

it('a settings save re-validates against the locked policy version', function () {
    // The request validated against an older version; a policy save committed before the lock.
    $store = Store::factory()->create();
    PricingPolicy::factory()->create(['small_fee_min' => '30.00', 'small_fee_default' => '30.00', 'medium_fee_min' => '40.00', 'medium_fee_default' => '40.00']);
    $data = policySettingsPayload();
    foreach (['deferred_cod_enabled', 'digital_cod_prefunding_enabled', 'cod_conversion_enabled', 'mixed_cod_funding_enabled'] as $flag) {
        $data[$flag] = (bool) $data[$flag];
    }

    try {
        app(UpdateStoreSettings::class)->handle($store->owner->user, $store, $data);
        $this->fail('Expected PRICING_POLICY_CHANGED.');
    } catch (BusinessRuleException $exception) {
        expect($exception->errorCode)->toBe('PRICING_POLICY_CHANGED')
            ->and($exception->status)->toBe(409);
    }

    expect($store->settings()->first()->small_parcel_fee)->toBe('25.00');
});
