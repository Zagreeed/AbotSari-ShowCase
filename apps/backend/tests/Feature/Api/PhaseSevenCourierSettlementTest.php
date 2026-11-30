<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ClaimCredentialStatus;
use App\Enums\CodFundingMode;
use App\Enums\CourierSettlementFundingSource;
use App\Enums\CourierSettlementStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\ClaimCredential;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\User;
use App\Policies\CourierSettlementPolicy;
use App\Services\Payment\CourierSettlementService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/** @return array{Store, User, Booking, Parcel} */
function phaseSevenActiveParcel(): array
{
    $store = Store::factory()->create();
    $store->settings()->update(['reserved_parcel_count' => 1]);
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'shopper_profile_id' => $shopper->shopperProfile->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 2,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Pending,
        'is_cod' => true,
        'cod_amount' => '100.00',
        'cod_funding_mode' => CodFundingMode::Digital,
        'digital_payment_provider' => PaymentMethod::Gcash,
        'digital_cod_amount' => '100.00',
        'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '2.00',
        'cod_conversion_fee' => '2.00',
        'digital_expected_total' => '102.00',
        'cash_expected_total' => '0.00',
        'reservation_expires_at' => now()->addHour(),
    ]);
    $reference = $booking->paymentReferences()->create([
        'purpose' => PaymentPurpose::BookingPayment,
        'submitted_by_user_id' => $shopper->id,
        'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => PaymentMethod::Gcash,
        'amount' => '132.00', 'expected_amount' => '132.00', 'variance_amount' => '0.00',
        'currency' => 'PHP', 'status' => PaymentStatus::Confirmed, 'submitted_at' => now(), 'verified_at' => now(),
    ]);
    foreach ([[PaymentObligationType::ServiceFee, null, '30.00'], [PaymentObligationType::CodPrincipal, $parcel->id, '100.00'], [PaymentObligationType::CodConversionFee, $parcel->id, '2.00']] as [$type, $parcelId, $amount]) {
        $obligation = PaymentObligation::factory()->create([
            'booking_id' => $booking->id, 'parcel_id' => $parcelId, 'obligation_type' => $type,
            'direction' => PaymentDirection::Inbound, 'due_stage' => PaymentDueStage::Activation,
            'payment_method' => PaymentMethod::Gcash, 'amount' => $amount,
        ]);
        PaymentAllocation::factory()->create(['payment_reference_id' => $reference->id, 'payment_obligation_id' => $obligation->id, 'amount' => $amount]);
    }
    StoreCreditLedgerEntry::query()->create([
        'store_id' => $store->id, 'actor_user_id' => $store->owner->user_id,
        'entry_type' => 'purchase_credit', 'delta' => 10, 'source_key' => "phase7:test:credit:{$store->id}",
        'occurred_at' => now(),
    ]);

    return [$store, $shopper, $booking, $parcel];
}

it('records an exact server-derived settlement idempotently and exposes participant-safe detail', function (): void {
    Storage::fake('local');
    [$store, $shopper, $booking, $parcel] = phaseSevenActiveParcel();
    $url = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/payment";
    $payload = ['actual_cod_amount' => '100.00', 'notes' => 'Cash handed to courier.', 'evidence' => UploadedFile::fake()->image('receipt.jpg')];
    $response = $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-payment')->post($url, $payload, ['Accept' => 'application/json'])
        ->assertOk()->assertJsonPath('data.status', 'paid')->assertJsonPath('data.funding_source', 'prefunded_digital')->assertJsonPath('data.actual_cod_amount', '100.00');
    $this->withHeader('Idempotency-Key', 'phase7-payment')->post($url, $payload, ['Accept' => 'application/json'])->assertOk();

    expect(CourierSettlement::query()->count())->toBe(1)->and(CourierSettlement::firstOrFail()->events()->count())->toBe(1);
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement")
        ->assertOk()->assertJsonPath('data.id', $response->json('data.id'))->assertJsonMissingPath('data.events.0.private_file_id');

    $settlement = CourierSettlement::query()->with('events')->firstOrFail();
    $evidenceUrl = "/api/v1/courier-settlements/{$settlement->id}/events/{$settlement->events->first()->id}/evidence";
    $evidenceResponse = $this->get($evidenceUrl)->assertOk();
    expect($evidenceResponse->headers->get('Cache-Control'))->toContain('private')->toContain('no-store');

    $this->withToken(bookingActor($store->owner->user))->get($evidenceUrl)->assertOk();

    $administrator = administrator();
    $this->withToken(adminToken($administrator))->get('/api/v1/admin'.substr($evidenceUrl, strlen('/api/v1')))->assertOk();

    $outsider = User::factory()->shopper()->create();
    $outsider->shopperProfile()->create();
    $this->withToken(bookingActor($outsider))->get($evidenceUrl)->assertNotFound();
    $this->postJson($url, ['actual_cod_amount' => '100.00'])->assertForbidden();

    $otherStore = Store::factory()->create();
    $this->withToken(bookingActor($otherStore->owner->user))
        ->getJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement")
        ->assertNotFound();
});

it('hydrates the existing settlement inverse and returns precise owner affordances without lazy loading', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $settlement = CourierSettlement::query()->create([
        'parcel_id' => $parcel->id,
        'status' => CourierSettlementStatus::Paid,
        'funding_source' => CourierSettlementFundingSource::PrefundedDigital,
        'expected_cod_amount' => '100.00',
        'actual_cod_amount' => '100.00',
        'effective_cod_amount' => '100.00',
        'paid_at' => now(),
        'currency' => 'PHP',
    ]);
    $owner = $store->owner->user->load('storeOwnerProfile');

    Model::preventLazyLoading();
    try {
        $this->actingAs($owner, 'sanctum')
            ->getJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement")
            ->assertOk()
            ->assertJsonPath('data.currency', 'PHP')
            ->assertJsonPath('data.allowed_actions', ['refusal']);
    } finally {
        Model::preventLazyLoading(false);
    }

    expect($settlement->fresh()->parcel_id)->toBe($parcel->id);
});

it('advertises only actions that are valid for the viewer and current booking parcel and settlement state', function (): void {
    [$store, $shopper, $booking, $parcel] = phaseSevenActiveParcel();
    $ownerUrl = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement";
    $shopperUrl = "/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement";

    $this->withToken(bookingActor($store->owner->user))->getJson($ownerUrl)
        ->assertOk()->assertJsonPath('data.allowed_actions', ['payment', 'refusal']);
    $this->withToken(bookingActor($shopper))->getJson($shopperUrl)
        ->assertOk()->assertJsonPath('data.allowed_actions', []);

    $booking->update(['status' => BookingStatus::Cancelled]);
    $this->withToken(bookingActor($store->owner->user))->getJson($ownerUrl)
        ->assertOk()->assertJsonPath('data.allowed_actions', []);

    $booking->update(['status' => BookingStatus::Active]);
    $parcel->update(['is_cod' => false]);
    $this->getJson($ownerUrl)->assertOk()->assertJsonPath('data.allowed_actions', []);

    $parcel->update(['is_cod' => true]);
    $settlement = CourierSettlement::query()->create([
        'parcel_id' => $parcel->id,
        'status' => CourierSettlementStatus::Paid,
        'funding_source' => CourierSettlementFundingSource::PrefundedDigital,
        'expected_cod_amount' => '100.00',
        'actual_cod_amount' => '100.00',
        'effective_cod_amount' => '100.00',
        'paid_at' => now(),
    ]);
    $this->getJson($ownerUrl)->assertOk()->assertJsonPath('data.allowed_actions', ['refusal']);

    $settlement->update(['status' => CourierSettlementStatus::Refused, 'refused_at' => now()]);
    $this->getJson($ownerUrl)->assertOk()->assertJsonPath('data.allowed_actions', ['reversal']);

    $settlement->update(['status' => CourierSettlementStatus::Reversed, 'reversed_at' => now()]);
    $this->getJson($ownerUrl)->assertOk()->assertJsonPath('data.allowed_actions', ['recovery']);

    $settlement->update(['status' => CourierSettlementStatus::Recovered, 'recovered_at' => now()]);
    $this->getJson($ownerUrl)->assertOk()->assertJsonPath('data.allowed_actions', []);
});

it('rejects refusal for a non COD parcel without settlement or lifecycle side effects', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $parcel->update([
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_payment_provider' => null,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '0.00',
        'cod_conversion_fee' => '0.00',
        'digital_expected_total' => '0.00',
        'cash_expected_total' => '0.00',
    ]);
    $obligationCount = PaymentObligation::query()->count();
    $reservedCount = $store->settings->fresh()->reserved_parcel_count;

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-non-cod-refusal')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/refusal", ['reason' => 'Courier refused the handoff.'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'COURIER_SETTLEMENT_INVALID_TRANSITION');

    expect($parcel->fresh()->status)->toBe(ParcelStatus::Pending)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Active)
        ->and($store->settings->fresh()->reserved_parcel_count)->toBe($reservedCount)
        ->and(CourierSettlement::query()->count())->toBe(0)
        ->and(PaymentObligation::query()->count())->toBe($obligationCount)
        ->and(DeferredCodRecord::query()->count())->toBe(0);
});

it('authorizes settlement evidence through its policy and scopes events to their settlement', function (): void {
    Storage::fake('local');
    [$store, $shopper, $booking, $parcel] = phaseSevenActiveParcel();
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement";
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-policy-evidence')
        ->post($base.'/payment', ['actual_cod_amount' => '100.00', 'evidence' => UploadedFile::fake()->image('proof.jpg')], ['Accept' => 'application/json'])
        ->assertOk();
    $settlement = CourierSettlement::query()->with('events')->firstOrFail();
    $event = $settlement->events->first();
    $url = "/api/v1/courier-settlements/{$settlement->id}/events/{$event->id}/evidence";

    expect(Gate::getPolicyFor(CourierSettlement::class))->toBeInstanceOf(CourierSettlementPolicy::class);

    $this->withToken(bookingActor($shopper))->get($url)->assertOk();
    $this->withToken(bookingActor($store->owner->user))->get($url)->assertOk();
    $administrator = administrator();
    $this->withToken(adminToken($administrator))->get('/api/v1/admin'.substr($url, strlen('/api/v1')))->assertOk();

    $outsider = User::factory()->shopper()->create();
    $outsider->shopperProfile()->create();
    $this->withToken(bookingActor($outsider))->get($url)->assertNotFound();

    [, , , $otherParcel] = phaseSevenActiveParcel();
    $otherSettlement = CourierSettlement::query()->create([
        'parcel_id' => $otherParcel->id,
        'status' => CourierSettlementStatus::Paid,
        'funding_source' => CourierSettlementFundingSource::PrefundedDigital,
        'expected_cod_amount' => '100.00',
        'actual_cod_amount' => '100.00',
        'effective_cod_amount' => '100.00',
        'paid_at' => now(),
    ]);
    $otherEvent = $otherSettlement->events()->create(['event_type' => 'payment_confirmed', 'occurred_at' => now()]);
    $this->withToken(bookingActor($shopper))
        ->get("/api/v1/courier-settlements/{$settlement->id}/events/{$otherEvent->id}/evidence")
        ->assertNotFound();
});

it('rejects client attempts to set server-owned settlement fields', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-server-owned')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/payment", [
            'actual_cod_amount' => '100.00',
            'funding_source' => 'prefunded_cash',
            'effective_cod_amount' => '0.01',
        ])->assertUnprocessable()->assertJsonValidationErrors(['funding_source', 'effective_cod_amount']);

    expect($parcel->courierSettlement()->exists())->toBeFalse();
});

it('derives bounded funding sources from the immutable parcel snapshot', function (): void {
    [, , , $parcel] = phaseSevenActiveParcel();
    $service = app(CourierSettlementService::class);

    foreach ([
        CodFundingMode::Cash->value => CourierSettlementFundingSource::PrefundedCash,
        CodFundingMode::Digital->value => CourierSettlementFundingSource::PrefundedDigital,
        CodFundingMode::Mixed->value => CourierSettlementFundingSource::PrefundedMixed,
        CodFundingMode::None->value => CourierSettlementFundingSource::LegacyUnspecified,
    ] as $mode => $expected) {
        $parcel->update(['cod_funding_mode' => $mode]);
        expect($service->fundingSource($parcel->fresh()))->toBe($expected);
    }
});

it('requires a matching approved and reconciled adjustment for an actual COD mismatch', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-mismatch')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/payment", ['actual_cod_amount' => '99.99'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'COURIER_SETTLEMENT_AMOUNT_MISMATCH');
    expect($parcel->courierSettlement()->exists())->toBeFalse();
});

it('expires only the refused parcel and creates deterministic principal and conversion refunds before payment', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-refusal')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/refusal", ['reason' => 'Courier refused the handoff.'])
        ->assertOk()->assertJsonPath('data.status', 'refused');

    expect($parcel->fresh()->status)->toBe(ParcelStatus::Expired)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Expired)
        ->and($store->settings->fresh()->reserved_parcel_count)->toBe(0)
        ->and(PaymentObligation::query()->where('courier_settlement_id', $parcel->courierSettlement->id)->where('direction', PaymentDirection::Outbound)->count())->toBe(2);
});

it('retains conversion fees after paid refusal and creates principal refund only after reversal and recovery', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement";
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-paid')->postJson($base.'/payment', ['actual_cod_amount' => '100.00'])->assertOk();
    $this->withHeader('Idempotency-Key', 'phase7-paid-refusal')->postJson($base.'/refusal', ['reason' => 'Courier later refused custody.'])->assertOk();
    expect(PaymentObligation::query()->where('courier_settlement_id', $parcel->courierSettlement->id)->exists())->toBeFalse();
    $this->withHeader('Idempotency-Key', 'phase7-reversal')->postJson($base.'/reversal', ['reason' => 'Courier reversed the charge.'])->assertOk();
    $this->withHeader('Idempotency-Key', 'phase7-recovery')->postJson($base.'/recovery', ['reason' => 'Store recovered the principal.'])->assertOk()->assertJsonPath('data.status', 'recovered');

    $refunds = PaymentObligation::query()->where('courier_settlement_id', $parcel->courierSettlement->id)->get();
    expect($refunds)->toHaveCount(1)->and($refunds->first()->amount)->toBe('100.00')->and($parcel->courierSettlement->fresh()->status)->toBe(CourierSettlementStatus::Recovered);
});

it('returns valid scan separately from blocked release eligibility and rejects completion atomically', function (): void {
    Storage::fake('local');
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}";
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-receipt-payment')->postJson($base.'/courier-settlement/payment', ['actual_cod_amount' => '100.00'])->assertOk();
    $this->withHeader('Idempotency-Key', 'phase7-receipt')->post($base.'/receive', ['receipt_photo' => UploadedFile::fake()->image('parcel.jpg', 640, 480)], ['Accept' => 'application/json'])->assertOk();
    PaymentObligation::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'obligation_type' => PaymentObligationType::Adjustment,
        'direction' => PaymentDirection::Inbound, 'due_stage' => PaymentDueStage::AdjustmentResolution,
        'payment_method' => PaymentMethod::Cash, 'amount' => '1.00',
    ]);
    $payload = 'abotsari_claim:v1:phase7-credential';
    ClaimCredential::query()->create([
        'parcel_id' => $parcel->id, 'token_hash' => hash('sha256', $payload), 'generation' => 99,
        'status' => ClaimCredentialStatus::Active, 'generated_at' => now(), 'expires_at' => now()->addMinutes(10),
    ]);
    $verification = $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $payload])
        ->assertCreated()->assertJsonPath('data.result', 'valid')->assertJsonPath('data.release_eligibility.is_eligible', false)
        ->assertJsonPath('data.release_eligibility.blocking_reasons.0', 'outstanding_payment_obligation');
    $this->withHeader('Idempotency-Key', 'phase7-blocked-release')->postJson('/api/v1/store-owner/claim-verifications/'.$verification->json('data.id').'/complete')
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CLAIM_RELEASE_INELIGIBLE');
    expect($parcel->fresh()->status)->toBe(ParcelStatus::Received);
});

it('moves Deferred paid-by-store before receipt and cancels reimbursement after recovery', function (): void {
    [$store, , $booking, $parcel] = phaseSevenActiveParcel();
    $prefundingIds = $parcel->paymentObligations()->whereIn('obligation_type', [PaymentObligationType::CodPrincipal, PaymentObligationType::CodConversionFee])->pluck('id');
    PaymentAllocation::query()->whereIn('payment_obligation_id', $prefundingIds)->delete();
    $parcel->paymentObligations()->whereIn('obligation_type', [PaymentObligationType::CodPrincipal, PaymentObligationType::CodConversionFee])->delete();
    $parcel->update(['cod_funding_mode' => CodFundingMode::None, 'digital_payment_provider' => null]);
    $record = DeferredCodRecord::query()->create([
        'parcel_id' => $parcel->id, 'cod_amount' => '100.00', 'max_coverage' => '500.00',
        'currency' => 'PHP', 'conversion_enabled_snapshot' => true, 'conversion_rate_snapshot' => '2.00',
        'digital_conversion_fee' => '2.00', 'digital_reimbursement_total' => '102.00',
        'status' => DeferredCodStatus::Pending, 'requested_at' => now(), 'accepted_at' => now(),
    ]);
    $reimbursement = PaymentObligation::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id,
        'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
        'direction' => PaymentDirection::Inbound, 'due_stage' => PaymentDueStage::Claim,
        'amount' => '100.00',
    ]);
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement";

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase7-deferred-paid')
        ->postJson($base.'/payment', ['actual_cod_amount' => '100.00'])
        ->assertOk()->assertJsonPath('data.funding_source', 'store_deferred_cod');
    expect($record->fresh()->status)->toBe(DeferredCodStatus::PaidByStore)->and($record->fresh()->reimbursement_due_at)->not->toBeNull();

    $this->withHeader('Idempotency-Key', 'phase7-deferred-refused')->postJson($base.'/refusal', ['reason' => 'Courier refused after payment.'])->assertOk();
    $this->withHeader('Idempotency-Key', 'phase7-deferred-reversed')->postJson($base.'/reversal', ['reason' => 'Courier reversed payment.'])->assertOk();
    $this->withHeader('Idempotency-Key', 'phase7-deferred-recovered')->postJson($base.'/recovery', ['reason' => 'Store recovered the funds.'])->assertOk();

    expect($record->fresh()->status)->toBe(DeferredCodStatus::Cancelled)
        ->and($record->fresh()->cancelled_at)->not->toBeNull()
        ->and($reimbursement->fresh()->voided_at)->not->toBeNull();
    $record->update(['reimbursement_due_at' => now()->subDay()]);
    $this->withHeader('Idempotency-Key', 'phase7-deferred-no-default')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/mark-defaulted", ['reason' => 'Should remain cancelled.'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_NOT_OVERDUE');
});
