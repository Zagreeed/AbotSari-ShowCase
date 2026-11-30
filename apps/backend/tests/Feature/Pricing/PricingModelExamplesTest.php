<?php

use App\Enums\CreditLedgerEntryType;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/**
 * ABOTSARI_PRICING_MODEL.md section 7, run end to end through the quote, booking and acceptance
 * APIs. Store settings for every case: small 25.00, medium 35.00, conversion enabled at 2.00%,
 * Deferred COD enabled with a 3.00% premium.
 */
function pricingExampleStore(): Store
{
    $store = Store::factory()->create();
    $store->settings()->update([
        'small_parcel_fee' => '25.00',
        'medium_parcel_fee' => '35.00',
        'max_parcel_capacity' => 10,
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '5000.00',
        'mixed_cod_funding_enabled' => true,
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '2000.00',
        'deferred_cod_premium_rate' => '3.00',
    ]);
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234567']);

    return $store->refresh();
}

function pricingExampleShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

/** @param list<array<string, mixed>> $parcels */
function pricingExampleBook(Store $store, User $shopper, string $type, string $feeMethod, array $parcels): Booking
{
    $schedule = $type === 'pre_scheduled' ? ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()] : [];
    $id = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id,
            'booking_type' => $type,
            'service_fee_payment_method' => $feeMethod,
            'terms_version' => 'v1',
            'parcels' => array_map(fn (array $parcel): array => ['deferred_cod_requested' => false, ...$parcel, ...$schedule], $parcels),
        ])->assertCreated()->json('data.id');

    $qr = $type === 'walk_in' ? ['booking_qr' => test()->getJson("/api/v1/bookings/{$id}/booking-qr")->assertOk()->json('data.booking_qr')] : [];
    test()->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept", $qr)->assertOk();

    return Booking::findOrFail($id);
}

/** @return list<array{string, string|null, string}> the obligations owed before activation */
function pricingExampleObligations(Booking $booking): array
{
    return $booking->paymentObligations()->where('due_stage', 'activation')->orderBy('id')->get()
        ->map(fn ($obligation): array => [$obligation->obligation_type->value, $obligation->payment_method?->value, $obligation->amount])
        ->all();
}

/** @param list<array<string, mixed>> $parcels */
function pricingExampleQuote(Store $store, User $shopper, string $type, string $feeMethod, array $parcels): TestResponse
{
    $schedule = $type === 'pre_scheduled' ? ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()] : [];

    return test()->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => $type,
        'service_fee_payment_method' => $feeMethod,
        'parcels' => array_map(fn (array $parcel): array => [...$parcel, ...$schedule], $parcels),
    ])->assertOk();
}

it('E1 one small prepaid parcel costs 25.00 digital and reserves then debits one credit', function () {
    Storage::fake('local');
    $store = pricingExampleStore();
    $shopper = pricingExampleShopper();
    $parcels = [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false]];

    pricingExampleQuote($store, $shopper, 'pre_scheduled', 'gcash', $parcels)
        ->assertJsonPath('data.payment_breakdown.totals.digital_due', '25.00')
        ->assertJsonPath('data.payment_breakdown.totals.cash_due', '0.00');
    $booking = pricingExampleBook($store, $shopper, 'pre_scheduled', 'gcash', $parcels);

    expect(pricingExampleObligations($booking))->toBe([['service_fee', 'gcash', '25.00']])
        ->and($store->settings()->first()->reserved_parcel_count)->toBe(1);

    $owner = $store->owner->user;
    $reference = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'e1-fee')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-E1'])
        ->assertCreated()->json('data.id');
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'e1-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$reference}/confirm")->assertOk();
    $parcelId = $booking->parcels()->value('id');
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'e1-receive')
        ->post("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('receipt.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();

    $debit = $store->creditLedgerEntries()->where('entry_type', CreditLedgerEntryType::ParcelDebit)->sole();
    expect($debit->delta)->toBe(-1)
        ->and($debit->source_key)->toBe("parcel-receipt:{$parcelId}")
        ->and($store->settings()->first()->reserved_parcel_count)->toBe(0);
});

it('E2 one small cash COD 500 costs 525.00 cash', function () {
    $store = pricingExampleStore();
    $booking = pricingExampleBook($store, pricingExampleShopper(), 'walk_in', 'cash', [
        ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '500.00', 'cod_funding' => ['mode' => 'cash']],
    ]);

    expect(pricingExampleObligations($booking))->toBe([
        ['service_fee', 'cash', '25.00'],
        ['cod_principal', 'cash', '500.00'],
    ])->and($store->settings()->first()->reserved_parcel_count)->toBe(1);
});

it('E3 one small digital COD 500 adds a 10.00 conversion fee', function () {
    $store = pricingExampleStore();
    $booking = pricingExampleBook($store, pricingExampleShopper(), 'pre_scheduled', 'gcash', [
        ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '500.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']],
    ]);

    expect(pricingExampleObligations($booking))->toBe([
        ['service_fee', 'gcash', '25.00'],
        ['cod_principal', 'gcash', '500.00'],
        ['cod_conversion_fee', 'gcash', '10.00'],
    ]);
});

it('E4 mixed COD 600 digital 400 cash charges conversion on the digital portion only', function () {
    $store = pricingExampleStore();
    $booking = pricingExampleBook($store, pricingExampleShopper(), 'walk_in', 'gcash', [[
        'size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '1000.00',
        'cod_funding' => ['mode' => 'mixed', 'digital_payment_provider' => 'gcash', 'digital_cod_amount' => '600.00', 'cash_cod_amount' => '400.00'],
    ]]);

    // Digital: 25.00 + 600.00 + 12.00 = 637.00; cash: 400.00.
    expect(pricingExampleObligations($booking))->toBe([
        ['service_fee', 'gcash', '25.00'],
        ['cod_principal', 'cash', '400.00'],
        ['cod_principal', 'gcash', '600.00'],
        ['cod_conversion_fee', 'gcash', '12.00'],
    ]);
});

it('E5 three small and one medium prepaid cost 110.00 and reserve four credits', function () {
    $store = pricingExampleStore();
    $small = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false];
    $parcels = [$small, $small, $small, ['size_category' => 'medium', 'content_category' => 'other', 'is_cod' => false]];

    pricingExampleQuote($store, pricingExampleShopper(), 'pre_scheduled', 'gcash', $parcels)
        ->assertJsonPath('data.combined_service_fee', '110.00')
        ->assertJsonPath('data.credits.required', 4);
    $booking = pricingExampleBook($store, pricingExampleShopper(), 'pre_scheduled', 'gcash', $parcels);

    expect($booking->service_fee)->toBe('110.00')
        ->and($booking->parcels()->orderBy('position')->pluck('allocated_fee')->all())->toBe(['25.00', '25.00', '25.00', '35.00'])
        ->and(pricingExampleObligations($booking))->toBe([['service_fee', 'gcash', '110.00']])
        ->and($store->settings()->first()->reserved_parcel_count)->toBe(4)
        ->and($store->creditLedgerEntries()->where('entry_type', CreditLedgerEntryType::ParcelDebit)->count())->toBe(0);
});

it('E6 on-demand all-deferred medium 800 settles 859.00 cash at claim', function () {
    Storage::fake('local');
    $store = pricingExampleStore();
    $shopper = pricingExampleShopper();
    $owner = $store->owner->user;
    $booking = pricingExampleBook($store, $shopper, 'on_demand', 'cash', [
        ['size_category' => 'medium', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '800.00', 'deferred_cod_requested' => true],
    ]);
    $parcelId = $booking->parcels()->value('id');

    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'e6-paid')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcelId}/deferred-cod/mark-paid")->assertOk();
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'e6-receive')
        ->post("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('cod.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'e6-reimburse')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcelId}/deferred-cod/confirm-reimbursement", ['payment_method' => 'cash'])
        ->assertOk();

    // At claim, in cash: 35.00 fee + 800.00 principal + 24.00 premium.
    expect($booking->paymentReferences()->where('purpose', 'deferred_cod_reimbursement')->sole()->amount)->toBe('859.00');
});

it('E7 on-demand deferred plus digital COD activates at 560.00 and reimburses 824.00 cash or 840.00 digital', function () {
    $store = pricingExampleStore();
    $shopper = pricingExampleShopper();
    $parcels = [
        ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '800.00', 'deferred_cod_requested' => true],
        ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '500.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']],
    ];

    pricingExampleQuote($store, $shopper, 'on_demand', 'gcash', $parcels)
        ->assertJsonPath('data.payment_breakdown.totals.digital_due', '560.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.cash.total_due', '824.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital.total_due', '840.00');
    $booking = pricingExampleBook($store, $shopper, 'on_demand', 'gcash', $parcels);

    // Online before activation: 50.00 fees + 500.00 principal + 10.00 conversion.
    expect(pricingExampleObligations($booking))->toBe([
        ['service_fee', 'gcash', '50.00'],
        ['cod_principal', 'gcash', '500.00'],
        ['cod_conversion_fee', 'gcash', '10.00'],
    ])->and($store->settings()->first()->reserved_parcel_count)->toBe(2);
});

it('S7 a store with three available credits is not bookable for four parcels', function () {
    $store = pricingExampleStore();
    $store->creditLedgerEntries()->delete();
    $store->creditLedgerEntries()->create([
        'entry_type' => CreditLedgerEntryType::AdjustmentCredit, 'delta' => 3, 'source_key' => "s7-credit:{$store->id}", 'occurred_at' => now(),
    ]);
    $small = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false];

    pricingExampleQuote($store, pricingExampleShopper(), 'pre_scheduled', 'gcash', [$small, $small, $small, $small])
        ->assertJsonPath('data.is_available', false)
        ->assertJsonPath('data.credits.available', 3)
        ->assertJsonFragment(['parcel_credits_exhausted']);
    pricingExampleQuote($store, pricingExampleShopper(), 'pre_scheduled', 'gcash', [$small, $small, $small])
        ->assertJsonPath('data.is_available', true);
});
