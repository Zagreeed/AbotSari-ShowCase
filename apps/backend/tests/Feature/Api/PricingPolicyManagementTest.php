<?php

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Notification;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** The launch policy (4.1) as a save payload, with the fields under test overridden. */
function policyPayload(array $overrides = []): array
{
    return [
        'small_fee_min' => '20.00', 'small_fee_max' => '40.00', 'small_fee_default' => '20.00',
        'medium_fee_min' => '30.00', 'medium_fee_max' => '60.00', 'medium_fee_default' => '30.00',
        'conversion_rate_min' => '0.00', 'conversion_rate_max' => '5.00', 'conversion_rate_default' => '2.00',
        'deferred_premium_rate_min' => '0.00', 'deferred_premium_rate_max' => '5.00', 'deferred_premium_rate_default' => '3.00',
        'welcome_credits' => 5,
        'reason' => 'Quarterly price review',
        ...$overrides,
    ];
}

function policyStore(array $settings): Store
{
    $store = Store::factory()->create();
    $store->settings()->update($settings);

    return $store->refresh();
}

function policyShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

function policyBooking(Store $store, User $shopper): int
{
    $payload = bookingPayload($store, 'pre_scheduled');

    return test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
}

it('S4 raising minimums clamps stores, audits, notifies, reprices pending bookings at acceptance and leaves active bookings unchanged', function () {
    $store = policyStore(['small_parcel_fee' => '20.00', 'medium_parcel_fee' => '30.00']);
    $shopper = policyShopper();
    $owner = $store->owner->user;
    $activeId = policyBooking($store, $shopper);
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 's4-accept-active')
        ->postJson("/api/v1/store-owner/bookings/{$activeId}/accept")->assertOk();
    payOnline($shopper, $owner, $activeId, 's4-pay-active');
    $pendingId = policyBooking($store, $shopper);
    expect(Booking::findOrFail($pendingId)->service_fee)->toBe('20.00');

    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 's4-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload([
            'small_fee_min' => '22.00', 'small_fee_default' => '22.00', 'medium_fee_min' => '32.00', 'medium_fee_default' => '32.00',
        ]))
        ->assertCreated()
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.stores_adjusted', 1);

    $settings = $store->settings()->first();
    expect($settings->small_parcel_fee)->toBe('22.00')
        ->and($settings->medium_parcel_fee)->toBe('32.00');
    $audit = AuditLog::query()->where('action', 'store.settings.clamped')->sole();
    expect($audit->subject_id)->toBe($store->id)
        ->and($audit->metadata)->toBe(['policy_version' => 2, 'changes' => [
            'small_parcel_fee' => ['old' => '20.00', 'new' => '22.00'],
            'medium_parcel_fee' => ['old' => '30.00', 'new' => '32.00'],
        ]])
        ->and(Notification::query()->where('recipient_user_id', $owner->id)->where('type', 'store_settings.prices_adjusted')->count())->toBe(1)
        ->and(AuditLog::query()->where('action', 'pricing_policy.saved')->count())->toBe(1);

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 's4-accept-pending')
        ->postJson("/api/v1/store-owner/bookings/{$pendingId}/accept")->assertOk();
    $active = Booking::findOrFail($activeId);
    expect(Booking::findOrFail($pendingId)->service_fee)->toBe('22.00')
        ->and($active->service_fee)->toBe('20.00')
        ->and($active->parcels()->value('allocated_fee'))->toBe('20.00')
        ->and($active->paymentObligations()->where('obligation_type', 'service_fee')->value('amount'))->toBe('20.00');
});

it('S5 lowering maximums clamps to 35 and 36 and keeps medium at least small', function () {
    $store = policyStore(['small_parcel_fee' => '38.00', 'medium_parcel_fee' => '40.00']);

    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 's5-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload(['small_fee_max' => '35.00', 'medium_fee_max' => '36.00']))
        ->assertCreated()->assertJsonPath('data.stores_adjusted', 1);

    $settings = $store->settings()->first();
    expect($settings->small_parcel_fee)->toBe('35.00')
        ->and($settings->medium_parcel_fee)->toBe('36.00');
});

it('S6 rejects an invalid policy and creates no version', function (array $overrides, string $field) {
    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 's6-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload($overrides))
        ->assertUnprocessable()->assertJsonValidationErrors($field);

    expect(PricingPolicy::query()->count())->toBe(1);
})->with([
    'medium_fee_min below small_fee_min' => [['small_fee_min' => '25.00', 'small_fee_default' => '25.00', 'medium_fee_min' => '24.00', 'medium_fee_default' => '30.00'], 'medium_fee_min'],
    'a fee over 200' => [['medium_fee_max' => '200.01'], 'medium_fee_max'],
    'no reason' => [['reason' => ''], 'reason'],
    'a rate over 10 percent' => [['conversion_rate_max' => '10.01'], 'conversion_rate_max'],
    'a default outside its range' => [['conversion_rate_default' => '6.00'], 'conversion_rate_default'],
    'too many welcome credits' => [['welcome_credits' => 51], 'welcome_credits'],
]);

it('never touches stores already inside the range and keeps disabled rates at zero', function () {
    $inside = policyStore(['small_parcel_fee' => '25.00', 'medium_parcel_fee' => '35.00']);
    $disabled = policyStore(['small_parcel_fee' => '25.00', 'medium_parcel_fee' => '35.00', 'cod_conversion_rate' => '0.00', 'deferred_cod_premium_rate' => '0.00']);
    $enabled = policyStore([
        'small_parcel_fee' => '25.00', 'medium_parcel_fee' => '35.00',
        'digital_cod_prefunding_enabled' => true, 'cod_conversion_enabled' => true, 'cod_conversion_rate' => '0.50',
        'deferred_cod_enabled' => true, 'deferred_cod_premium_rate' => '4.00',
    ]);
    $before = $inside->settings()->first()->lock_version;

    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 'rates-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload(['conversion_rate_min' => '1.00', 'conversion_rate_default' => '2.00', 'deferred_premium_rate_max' => '3.00', 'deferred_premium_rate_default' => '3.00']))
        ->assertCreated()->assertJsonPath('data.stores_adjusted', 1);

    expect($inside->settings()->first()->lock_version)->toBe($before)
        ->and($disabled->settings()->first()->cod_conversion_rate)->toBe('0.00')
        ->and($enabled->settings()->first()->cod_conversion_rate)->toBe('1.00')
        ->and($enabled->settings()->first()->deferred_cod_premium_rate)->toBe('3.00');
});

it('adjusts no stores when only a default changes', function () {
    policyStore(['small_parcel_fee' => '20.00', 'medium_parcel_fee' => '30.00']);

    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 'default-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload(['small_fee_default' => '25.00', 'medium_fee_default' => '35.00']))
        ->assertCreated()->assertJsonPath('data.stores_adjusted', 0);

    expect(PricingPolicy::current()->small_fee_default)->toBe('25.00');
});

it('previews the same clamp counts a save produces without writing anything', function () {
    policyStore(['small_parcel_fee' => '20.00', 'medium_parcel_fee' => '30.00']);
    policyStore(['small_parcel_fee' => '21.00', 'medium_parcel_fee' => '45.00']);
    policyStore(['small_parcel_fee' => '30.00', 'medium_parcel_fee' => '45.00']);
    $candidate = policyPayload(['small_fee_min' => '22.00', 'small_fee_default' => '22.00', 'medium_fee_min' => '32.00', 'medium_fee_default' => '32.00']);
    $token = adminToken(administrator());

    $this->withToken($token)->postJson('/api/v1/admin/pricing-policy/preview', collect($candidate)->except('reason')->all())
        ->assertOk()
        ->assertJsonPath('data.stores_affected', 2)
        ->assertJsonPath('data.per_field', ['small_parcel_fee' => 2, 'medium_parcel_fee' => 1, 'cod_conversion_rate' => 0, 'deferred_cod_premium_rate' => 0]);
    expect(PricingPolicy::query()->count())->toBe(1)
        ->and(AuditLog::query()->where('action', 'store.settings.clamped')->count())->toBe(0);

    $this->withToken($token)->postJson('/api/v1/admin/pricing-policy/preview', policyPayload(['medium_fee_max' => '999.00']))
        ->assertUnprocessable()->assertJsonValidationErrors('medium_fee_max');

    $this->withToken($token)->withHeader('Idempotency-Key', 'preview-then-save')
        ->postJson('/api/v1/admin/pricing-policy', $candidate)->assertCreated()->assertJsonPath('data.stores_adjusted', 2);
});

it('replays an idempotent save with the same version and report', function () {
    policyStore(['small_parcel_fee' => '20.00', 'medium_parcel_fee' => '30.00']);
    $token = adminToken(administrator());
    $payload = policyPayload(['small_fee_min' => '22.00', 'small_fee_default' => '22.00']);

    $this->withToken($token)->withHeader('Idempotency-Key', 'replayed')->postJson('/api/v1/admin/pricing-policy', $payload)
        ->assertCreated()->assertJsonPath('data.version', 2)->assertJsonPath('data.stores_adjusted', 1);
    $this->withToken($token)->withHeader('Idempotency-Key', 'replayed')->postJson('/api/v1/admin/pricing-policy', $payload)
        ->assertCreated()->assertJsonPath('data.version', 2)->assertJsonPath('data.stores_adjusted', 1);
    $this->withToken($token)->withHeader('Idempotency-Key', 'replayed')->postJson('/api/v1/admin/pricing-policy', policyPayload())
        ->assertConflict();

    expect(PricingPolicy::query()->count())->toBe(2)
        ->and(Notification::query()->where('type', 'store_settings.prices_adjusted')->count())->toBe(1);
});

it('requires an idempotency key and an administrator to save', function () {
    $store = Store::factory()->create();

    $this->withToken(adminToken(administrator()))->postJson('/api/v1/admin/pricing-policy', policyPayload())
        ->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'owner-save')
        ->postJson('/api/v1/admin/pricing-policy', policyPayload())->assertForbidden();
    $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/admin/pricing-policy/preview', policyPayload())->assertForbidden();
});
