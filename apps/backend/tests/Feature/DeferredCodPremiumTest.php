<?php

use App\Enums\DeferredCodStatus;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentObligation;
use App\Models\Store;
use App\Models\User;
use App\Services\Payment\CourierSettlementEligibility;
use App\Services\Payment\CourierSettlementService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/**
 * Deferred COD asks the store to release its own cash to the courier and wait for the claim. The
 * premium prices that risk, so it is owed on every reimbursement method, unlike the conversion fee,
 * which prices wallet liquidity and so lands on the digital methods only.
 */
function premiumStore(string $premiumRate = '3.00'): Store
{
    $store = Store::factory()->create();
    $store->settings()->update([
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '1000.00',
        'deferred_cod_premium_rate' => $premiumRate,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'digital_cod_prefunding_enabled' => true,
        'max_digital_cod_amount' => '1000.00',
    ]);
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234567']);

    return $store->refresh();
}

function premiumShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

/**
 * A Deferred parcel worth 800.00. `$alongsidePrefunded` adds a second, digitally prefunded COD
 * parcel: that is what keeps the booking off the all-Deferred path, so its service fee stays
 * online and its reimbursement may still be digital.
 *
 * @return array{int, int, User}
 */
function premiumBooking(Store $store, string $key, bool $alongsidePrefunded = false): array
{
    $shopper = premiumShopper();
    $payload = bookingPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = $alongsidePrefunded ? 'gcash' : 'cash';
    $payload['parcels'][0]['is_cod'] = true;
    $payload['parcels'][0]['cod_amount'] = '800.00';
    $payload['parcels'][0]['deferred_cod_requested'] = true;
    if ($alongsidePrefunded) {
        $payload['parcels'][] = [
            'size_category' => 'small', 'content_category' => 'other',
            'is_cod' => true,
            'cod_amount' => '100.00',
            'deferred_cod_requested' => false,
            'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash'],
        ];
    }

    $created = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$key}-create")
        ->postJson('/api/v1/bookings', $payload)->assertCreated();

    return [$created->json('data.id'), $created->json('data.parcels.0.id'), $shopper];
}

/**
 * Accepts the booking. An all-Deferred booking owes nothing before activation, so acceptance alone
 * activates it; anything else still has to settle its online obligations first.
 */
function premiumActivate(Store $store, int $bookingId, User $shopper, string $key, bool $online = false): void
{
    $owner = $store->owner->user;
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-accept")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();
    if (! $online) {
        expect(Booking::findOrFail($bookingId)->status->value)->toBe('active');

        return;
    }
    $reference = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$key}-fee")
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => strtoupper($key).'-FEE'])
        ->assertCreated()->json('data.id');
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-fee-confirm")
        ->postJson("/api/v1/store-owner/payment-references/{$reference}/confirm")->assertOk();
    expect(Booking::findOrFail($bookingId)->status->value)->toBe('active');
}

/** Store fronts the cash, receives the parcel, and the shopper reaches a verified claim. */
function premiumReachClaim(Store $store, int $bookingId, int $parcelId, User $shopper, string $key): int
{
    $owner = $store->owner->user;
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-paid")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/mark-paid")
        ->assertOk()->assertJsonPath('data.status', DeferredCodStatus::PaidByStore->value);
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-receive")
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('cod.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();

    $qr = test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")
        ->assertOk()->json('data.qr_payload');

    return test()->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()->json('data.id');
}

it('snapshots the premium at acceptance and holds it against a later store rate change', function (): void {
    $store = premiumStore();
    [$bookingId, $parcelId] = premiumBooking($store, 'snapshot');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'snapshot-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();

    $record = DeferredCodRecord::query()->where('parcel_id', $parcelId)->firstOrFail();
    expect($record->premium_rate_snapshot)->toBe('3.00')
        ->and($record->premium_fee)->toBe('24.00')
        ->and($record->digital_conversion_fee)->toBe('16.00')
        // 800.00 principal + 16.00 conversion + 24.00 premium
        ->and($record->digital_reimbursement_total)->toBe('840.00');

    $store->settings()->update(['deferred_cod_premium_rate' => '5.00']);
    expect($record->fresh()->premium_fee)->toBe('24.00');
    expect(fn () => $record->fresh()->update(['premium_fee' => '1.00']))->toThrow(LogicException::class);
});

it('quotes the premium on both reimbursement options before the shopper commits', function (): void {
    $store = premiumStore();
    $shopper = premiumShopper();

    // All-Deferred: cash fee, and no digital reimbursement is quoted because none is available.
    $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand',
        'service_fee_payment_method' => 'cash',
        'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '800.00', 'deferred_cod_requested' => true]],
    ])->assertOk()
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.cash.premium_fee', '24.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.cash.total_due', '824.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital', null)
        // The premium is payable at claim, so it must not join the activation total.
        ->assertJsonPath('data.payment_breakdown.totals.cod_conversion_fee', '0.00');

    // Beside a prefunded parcel the booking pays online, so both options are quoted.
    $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand',
        'service_fee_payment_method' => 'gcash',
        'parcels' => [
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '800.00', 'deferred_cod_requested' => true],
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '100.00', 'deferred_cod_requested' => false, 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']],
        ],
    ])->assertOk()
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital.premium_fee', '24.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital.total_due', '840.00');
});

it('blocks release until a cash reimbursement covers the principal and the premium', function (): void {
    Storage::fake('local');
    $store = premiumStore();
    [$bookingId, $parcelId, $shopper] = premiumBooking($store, 'cash');
    premiumActivate($store, $bookingId, $shopper, 'cash');
    $verificationId = premiumReachClaim($store, $bookingId, $parcelId, $shopper, 'cash');
    $owner = $store->owner->user;

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cash-complete-early')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'DEFERRED_COD_REIMBURSEMENT_REQUIRED');

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cash-reimburse')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/confirm-reimbursement", ['payment_method' => 'cash'])
        ->assertOk()->assertJsonPath('data.status', DeferredCodStatus::Reimbursed->value);

    $premium = PaymentObligation::query()->where('booking_id', $bookingId)
        ->where('obligation_type', PaymentObligationType::DeferredCodPremium)->firstOrFail();
    $serviceFee = PaymentObligation::query()->where('booking_id', $bookingId)
        ->where('obligation_type', PaymentObligationType::ServiceFee)->firstOrFail();
    expect($premium->due_stage)->toBe(PaymentDueStage::Claim)
        ->and($premium->amount)->toBe('24.00')
        ->and($premium->payment_method->value)->toBe('cash')
        // The service fee waited for the counter too, booking-level so that whichever parcel is
        // claimed first settles it.
        ->and($serviceFee->due_stage)->toBe(PaymentDueStage::Claim)
        ->and($serviceFee->payment_method->value)->toBe('cash')
        ->and($serviceFee->parcel_id)->toBeNull()
        // One cash reference covering service fee, principal and premium, never one of them alone.
        ->and(Booking::findOrFail($bookingId)->paymentReferences()->where('purpose', 'deferred_cod_reimbursement')->value('amount'))->toBe('849.00');

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cash-complete')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertOk()->assertJsonPath('data.result', 'completed');
});

it('charges the premium alongside the conversion fee on a digital reimbursement', function (): void {
    Storage::fake('local');
    $store = premiumStore();
    [$bookingId, $parcelId, $shopper] = premiumBooking($store, 'digital', alongsidePrefunded: true);
    premiumActivate($store, $bookingId, $shopper, 'digital', online: true);
    $verificationId = premiumReachClaim($store, $bookingId, $parcelId, $shopper, 'digital');
    $owner = $store->owner->user;

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'digital-reference')
        ->postJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/reimbursement-reference", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-PREMIUM'])
        ->assertCreated()->assertJsonPath('data.amount', '840.00');
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'digital-confirm')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/confirm-reimbursement", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-PREMIUM'])
        ->assertOk()->assertJsonPath('data.status', DeferredCodStatus::Reimbursed->value);

    $amounts = PaymentObligation::query()->where('booking_id', $bookingId)
        ->where('due_stage', PaymentDueStage::Claim)->orderBy('id')
        ->pluck('amount', 'obligation_type')->all();
    expect($amounts)->toBe([
        'deferred_cod_reimbursement' => '800.00',
        'cod_conversion_fee' => '16.00',
        'deferred_cod_premium' => '24.00',
    ]);

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'digital-complete')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertOk()->assertJsonPath('data.result', 'completed');
});

it('voids the premium alongside the principal when the deferred arrangement is cancelled', function (): void {
    Storage::fake('local');
    $store = premiumStore();
    [$bookingId, $parcelId, $shopper] = premiumBooking($store, 'cancel', alongsidePrefunded: true);
    premiumActivate($store, $bookingId, $shopper, 'cancel', online: true);
    $owner = $store->owner->user;
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cancel-paid')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/mark-paid")->assertOk();

    // Binding a reimbursement method creates the principal, conversion fee and premium together.
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'cancel-reference')
        ->postJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/deferred-cod/reimbursement-reference", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-CANCEL'])
        ->assertCreated();
    $outstanding = fn (): int => PaymentObligation::query()->where('parcel_id', $parcelId)
        ->where('due_stage', PaymentDueStage::Claim)->whereNull('voided_at')->count();
    expect($outstanding())->toBe(3);

    app(CourierSettlementService::class)->cancelDeferred(Parcel::findOrFail($parcelId));

    // All three, not just the principal: a premium left outstanding would block release forever.
    expect($outstanding())->toBe(0)
        ->and(app(CourierSettlementEligibility::class)->forRelease(Booking::findOrFail($bookingId), Parcel::findOrFail($parcelId))['blocking_reasons'])
        ->not->toContain('outstanding_payment_obligation');
});

it('omits the premium entirely while the store leaves its rate at zero', function (): void {
    $store = premiumStore('0.00');
    [$bookingId, $parcelId] = premiumBooking($store, 'zero');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'zero-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();

    $record = DeferredCodRecord::query()->where('parcel_id', $parcelId)->firstOrFail();
    expect($record->premium_fee)->toBe('0.00')
        ->and($record->digital_reimbursement_total)->toBe('816.00');
});
