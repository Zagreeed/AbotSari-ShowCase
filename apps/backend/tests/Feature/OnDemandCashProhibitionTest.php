<?php

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * On-Demand is the booking a shopper makes while they are already away from home, so nothing can be
 * handed over in cash before the 30-minute activation deadline. The service fee and any COD
 * prefunding must be digital; cash returns only at claim, as a Deferred-COD reimbursement.
 */
function onDemandShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

function onDemandStore(): Store
{
    $store = Store::factory()->create();
    $store->settings()->update(['digital_cod_prefunding_enabled' => true, 'max_digital_cod_amount' => '5000.00']);
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234567']);

    return $store->refresh();
}

it('refuses a cash service fee for on-demand at both the quote and creation boundaries', function (): void {
    $shopper = onDemandShopper();
    $store = onDemandStore();
    $token = bookingActor($shopper);
    $parcels = [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false]];

    $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand', 'service_fee_payment_method' => 'cash', 'parcels' => $parcels,
    ])->assertUnprocessable()->assertJsonValidationErrors('service_fee_payment_method');

    $this->withToken($token)->withHeader('Idempotency-Key', 'on-demand-cash-fee')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'on_demand', 'service_fee_payment_method' => 'cash',
            'terms_version' => 'v1', 'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => false]],
        ])->assertUnprocessable()->assertJsonValidationErrors('service_fee_payment_method');
});

it('refuses cash and mixed COD funding for on-demand while allowing digital', function (): void {
    $shopper = onDemandShopper();
    $store = onDemandStore();
    $store->paymentMethods()->firstOrCreate(['method' => 'cash'], ['is_enabled' => true]);
    $store->settings()->update(['mixed_cod_funding_enabled' => true]);
    $token = bookingActor($shopper);
    $quote = fn (array $funding) => $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand',
        'service_fee_payment_method' => 'gcash',
        'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '400.00', 'cod_funding' => $funding]],
    ]);

    $quote(['mode' => 'cash'])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_funding.mode');
    $quote(['mode' => 'mixed', 'digital_payment_provider' => 'gcash', 'digital_cod_amount' => '250.00', 'cash_cod_amount' => '150.00'])
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_funding.mode');
    $quote(['mode' => 'digital', 'digital_payment_provider' => 'gcash'])->assertOk();
});

it('creates an on-demand booking funded entirely online', function (): void {
    $shopper = onDemandShopper();
    $store = onDemandStore();

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'on-demand-digital')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'on_demand', 'service_fee_payment_method' => 'gcash',
            'terms_version' => 'v1',
            'parcels' => [[
                'size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '400.00', 'deferred_cod_requested' => false,
                'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash'],
            ]],
        ])->assertCreated()->assertJsonPath('data.booking_type', 'on_demand')->assertJsonPath('data.status', 'pending');
});

it('leaves cash available to walk-in bookings', function (): void {
    $store = Store::factory()->create();

    $this->withToken(bookingActor(onDemandShopper()))->withHeader('Idempotency-Key', 'cash-still-allowed-walk-in')
        ->postJson('/api/v1/bookings', bookingPayload($store, 'walk_in'))
        ->assertCreated()->assertJsonPath('data.service_fee_payment_method', 'cash');
});

it('answers a non-COD deferred request once, identically, from either boundary', function (): void {
    $shopper = onDemandShopper();
    $store = onDemandStore();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '1000.00']);
    $token = bookingActor($shopper);
    $parcel = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => true];
    $expected = ['Deferred COD requires an on-demand COD parcel.'];

    $quote = $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand', 'service_fee_payment_method' => 'gcash', 'parcels' => [$parcel],
    ])->assertUnprocessable();

    $create = $this->withToken($token)->withHeader('Idempotency-Key', 'deferred-non-cod')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'on_demand', 'service_fee_payment_method' => 'gcash',
            'terms_version' => 'v1', 'parcels' => [$parcel],
        ])->assertUnprocessable();

    // One message, not two: a stale duplicate of this rule in CreateBookingRequest used to make
    // creation answer with both its own wording and the shared one.
    // The validation key contains dots, so it is read from the bag rather than as a json() path.
    expect($quote->json('errors')['parcels.0.deferred_cod_requested'] ?? null)->toBe($expected)
        ->and($create->json('errors')['parcels.0.deferred_cod_requested'] ?? null)->toBe($expected);
});

it('reports the same deferred booking-type error from the quote and creation boundaries', function (): void {
    $shopper = onDemandShopper();
    $store = onDemandStore();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '1000.00']);
    $token = bookingActor($shopper);
    $parcel = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '400.00', 'deferred_cod_requested' => true];

    $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash', 'parcels' => [$parcel],
    ])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.deferred_cod_requested');

    $this->withToken($token)->withHeader('Idempotency-Key', 'deferred-walk-in')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash',
            'terms_version' => 'v1', 'parcels' => [$parcel],
        ])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.deferred_cod_requested');
});
