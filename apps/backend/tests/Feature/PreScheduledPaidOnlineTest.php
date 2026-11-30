<?php

use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Pre-Scheduled is requested remotely and the shopper does not control when the store accepts, so
 * the 30-minute payment window opens at a moment they cannot plan a counter visit around. The
 * service fee and any COD prefunding must be digital; cash belongs to Walk-In.
 */
function preScheduledShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

function preScheduledStore(): Store
{
    $store = Store::factory()->create();
    $store->settings()->update(['digital_cod_prefunding_enabled' => true, 'max_digital_cod_amount' => '5000.00', 'mixed_cod_funding_enabled' => true]);
    $store->paymentMethods()->firstOrCreate(['method' => 'cash'], ['is_enabled' => true]);
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234567']);

    return $store->refresh();
}

/** @return array<string, string> */
function preScheduledWindow(): array
{
    return ['expected_from' => now('Asia/Manila')->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(2)->toDateString()];
}

it('refuses a cash service fee for pre-scheduled at both the quote and creation boundaries', function (): void {
    $store = preScheduledStore();
    $token = bookingActor(preScheduledShopper());
    $parcel = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => false, ...preScheduledWindow()];

    $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'pre_scheduled', 'service_fee_payment_method' => 'cash', 'parcels' => [$parcel],
    ])->assertUnprocessable()->assertJsonValidationErrors('service_fee_payment_method');

    $this->withToken($token)->withHeader('Idempotency-Key', 'pre-scheduled-cash-fee')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'pre_scheduled', 'service_fee_payment_method' => 'cash',
            'terms_version' => 'v1', 'parcels' => [$parcel],
        ])->assertUnprocessable()->assertJsonValidationErrors('service_fee_payment_method');
});

it('refuses cash and mixed COD funding for pre-scheduled while allowing digital', function (): void {
    $store = preScheduledStore();
    $token = bookingActor(preScheduledShopper());
    $quote = fn (array $funding) => $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'pre_scheduled',
        'service_fee_payment_method' => 'gcash',
        'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '400.00', 'cod_funding' => $funding, ...preScheduledWindow()]],
    ]);

    $quote(['mode' => 'cash'])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_funding.mode');
    $quote(['mode' => 'mixed', 'digital_payment_provider' => 'gcash', 'digital_cod_amount' => '250.00', 'cash_cod_amount' => '150.00'])
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_funding.mode');
    $quote(['mode' => 'digital', 'digital_payment_provider' => 'gcash'])->assertOk();
});

it('creates and accepts a pre-scheduled booking funded entirely online, starting today', function (): void {
    $store = preScheduledStore();

    $bookingId = $this->withToken(bookingActor(preScheduledShopper()))->withHeader('Idempotency-Key', 'pre-scheduled-digital')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'booking_type' => 'pre_scheduled', 'service_fee_payment_method' => 'gcash',
            'terms_version' => 'v1',
            'parcels' => [[
                'size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '400.00', 'deferred_cod_requested' => false,
                'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash'], ...preScheduledWindow(),
            ]],
        ])->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'pre-scheduled-digital-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertOk()->assertJsonPath('data.status', 'payment_required');
});

it('refuses to accept a legacy pre-scheduled booking that still carries a cash fee', function (): void {
    $store = preScheduledStore();

    $bookingId = $this->withToken(bookingActor(preScheduledShopper()))->withHeader('Idempotency-Key', 'pre-scheduled-legacy')
        ->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated()->json('data.id');
    // Created before the rule existed.
    Booking::whereKey($bookingId)->update(['payment_method' => 'cash']);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'pre-scheduled-legacy-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'PRE_SCHEDULED_CASH_UNSUPPORTED');
});
