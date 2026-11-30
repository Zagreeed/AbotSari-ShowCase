<?php

use App\Actions\Booking\AcceptBooking;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ClaimCredentialStatus;
use App\Enums\ClaimVerificationResult;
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
use App\Models\ClaimVerification;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/** @return array{Store, Booking, Parcel, DeferredCodRecord} */
function phaseSixReimbursement(string $rate = '2.00', DeferredCodStatus $status = DeferredCodStatus::PaidByStore): array
{
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        // An online service fee: cash on an On-Demand booking means the all-Deferred path, whose
        // whole claim is settled in cash, so no digital reimbursement would be offered at all.
        'payment_method' => PaymentMethod::Gcash,
        'payment_workflow_version' => 2,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Received,
        'is_cod' => true,
        'cod_amount' => '800.00',
        'received_at' => now(),
    ]);
    $fee = $rate === '0.00' ? '0.00' : '16.00';
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '800.00',
        'max_coverage' => '1000.00',
        'currency' => 'PHP',
        'conversion_enabled_snapshot' => true,
        'conversion_rate_snapshot' => $rate,
        'digital_conversion_fee' => $fee,
        'digital_reimbursement_total' => $rate === '0.00' ? '800.00' : '816.00',
        'status' => $status,
        'requested_at' => now()->subDay(),
        'accepted_at' => now()->subDay(),
        'paid_by_store_at' => now()->subHour(),
        'reimbursement_due_at' => now()->addDays(6),
        'defaulted_at' => $status === DeferredCodStatus::Defaulted ? now() : null,
    ]);
    foreach ([PaymentMethod::Gcash, PaymentMethod::Maya] as $provider) {
        PaymentReceiverSnapshot::factory()->create([
            'booking_id' => $booking->id,
            'provider' => $provider,
            'account_identifier' => $provider->value.'-private-account',
            'masked_identifier' => '*******1234',
        ]);
    }
    PaymentObligation::factory()->create([
        'booking_id' => $booking->id,
        'parcel_id' => $parcel->id,
        'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
        'direction' => PaymentDirection::Inbound,
        'due_stage' => PaymentDueStage::Claim,
        'payment_method' => null,
        'amount' => '800.00',
        'currency' => 'PHP',
        'source_key' => "v2:{$booking->id}:deferred:{$record->id}",
    ]);

    return [$store, $booking, $parcel, $record];
}

it('snapshots deferred conversion terms and every enabled digital receiver at acceptance', function (): void {
    $store = Store::factory()->create();
    $store->settings()->update([
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '1000.00',
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'digital_cod_prefunding_enabled' => true,
        'max_digital_cod_amount' => '1000.00',
    ]);
    foreach ([PaymentMethod::Gcash, PaymentMethod::Maya] as $provider) {
        $store->paymentMethods()->create([
            'method' => $provider,
            'is_enabled' => true,
            'account_identifier' => $provider->value.'-acceptance-account',
        ]);
    }
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Pending,
        'response_deadline_at' => now()->addMinutes(10),
        // On-Demand is paid online, so acceptance re-checks reject a cash service fee here.
        'payment_method' => PaymentMethod::Gcash,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'is_cod' => true,
        'cod_amount' => '800.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_payment_provider' => null,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        'expected_from' => null, 'expected_until' => null,
    ]);
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '800.00',
        'max_coverage' => '1000.00',
        'status' => DeferredCodStatus::Pending,
        'requested_at' => now(),
    ]);
    // A prefunded parcel beside the Deferred one. Without it every COD parcel would be Deferred,
    // the booking would settle entirely in cash at the counter, and no digital receiver would be
    // snapshotted because no digital reimbursement could ever be offered against it.
    Parcel::factory()->create([
        'booking_id' => $booking->id,
        'position' => 2,
        'is_cod' => true,
        'cod_amount' => '100.00',
        'cod_funding_mode' => CodFundingMode::Digital,
        'digital_payment_provider' => PaymentMethod::Gcash,
        'digital_cod_amount' => '100.00',
        'cash_cod_amount' => '0.00',
        'expected_from' => null, 'expected_until' => null,
    ]);

    app(AcceptBooking::class)->handle($store->owner, $booking, 'phase6-accept');
    $store->settings()->update(['cod_conversion_rate' => '5.00']);

    expect($record->fresh()->conversion_rate_snapshot)->toBe('2.00')
        ->and($record->fresh()->digital_conversion_fee)->toBe('16.00')
        ->and($record->fresh()->digital_reimbursement_total)->toBe('816.00')
        ->and($booking->paymentReceiverSnapshots()->pluck('provider')->map->value->sort()->values()->all())->toBe(['gcash', 'maya']);
});

it('records cash reimbursement as one confirmed principal allocation', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();

    $response = $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-cash')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => 'cash',
        ])->assertOk()->assertJsonPath('data.status', 'reimbursed');

    $reference = $record->paymentReferences()->firstOrFail();
    expect($record->fresh()->reimbursement_method)->toBe(PaymentMethod::Cash)
        ->and($reference->purpose)->toBe(PaymentPurpose::DeferredCodReimbursement)
        ->and($reference->status)->toBe(PaymentStatus::Confirmed)
        ->and($reference->amount)->toBe('800.00')
        ->and($reference->allocations()->count())->toBe(1)
        ->and($reference->allocations()->sum('amount'))->toEqual(800)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');
});

it('submits and confirms exact digital principal plus fee allocations', function (PaymentMethod $provider, DeferredCodStatus $status): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement(status: $status);
    $shopperToken = bookingActor($booking->shopper->user);

    $submitted = $this->withToken($shopperToken)->withHeader('Idempotency-Key', 'phase6-submit-'.$provider->value)
        ->postJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/reimbursement-reference", [
            'payment_method' => $provider->value,
            'external_reference' => strtoupper($provider->value).'-PHASE6',
        ])->assertCreated()
        ->assertJsonPath('data.amount', '816.00')
        ->assertJsonCount(2, 'data.proposed_allocations');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-confirm-'.$provider->value)
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => $provider->value,
            'external_reference' => strtoupper($provider->value).'-PHASE6',
        ])->assertOk()->assertJsonPath('data.reimbursement_breakdown.is_satisfied', true);

    $reference = $record->paymentReferences()->findOrFail($submitted->json('data.id'));
    expect($record->fresh()->reimbursement_method)->toBe($provider)
        ->and($reference->allocations()->count())->toBe(2)
        ->and($reference->allocations()->sum('amount'))->toEqual(816)
        ->and(PaymentAllocation::query()->whereHas('obligation', fn ($query) => $query->where('parcel_id', $parcel->id))->count())->toBe(2);
})->with([
    'GCash' => [PaymentMethod::Gcash, DeferredCodStatus::PaidByStore],
    'Maya late recovery' => [PaymentMethod::Maya, DeferredCodStatus::Defaulted],
]);

it('supports zero-fee digital reimbursement with one principal allocation', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement('0.00');

    $submitted = $this->withToken(bookingActor($booking->shopper->user))->withHeader('Idempotency-Key', 'phase6-zero-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/reimbursement-reference", [
            'payment_method' => 'gcash',
            'external_reference' => 'ZERO-FEE',
        ])->assertCreated()->assertJsonPath('data.amount', '800.00')->assertJsonCount(1, 'data.proposed_allocations');

    expect($record->paymentReferences()->findOrFail($submitted->json('data.id'))->allocationIntents()->count())->toBe(1)
        ->and(PaymentObligation::query()->where('source_key', "phase6:deferred-conversion:{$record->id}")->exists())->toBeFalse();
});

it('rejects client pricing and method switching after the first action', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();
    $shopperToken = bookingActor($booking->shopper->user);

    $this->withToken($shopperToken)->withHeader('Idempotency-Key', 'phase6-client-pricing')
        ->postJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/reimbursement-reference", [
            'payment_method' => 'gcash',
            'external_reference' => 'CLIENT-PRICE',
            'amount' => '800.00',
            'allocations' => [],
        ])->assertUnprocessable();

    $this->withToken($shopperToken)->withHeader('Idempotency-Key', 'phase6-lock-gcash')
        ->postJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/reimbursement-reference", [
            'payment_method' => 'gcash',
            'external_reference' => 'METHOD-LOCK',
        ])->assertCreated();

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-switch-cash')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => 'cash',
        ])->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_METHOD_LOCKED');

    expect($record->fresh()->reimbursement_method)->toBe(PaymentMethod::Gcash);
});

it('does not let another parcel allocation satisfy this deferred reimbursement', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();
    $other = Parcel::factory()->create(['booking_id' => $booking->id, 'position' => 2]);
    $otherObligation = PaymentObligation::factory()->create([
        'booking_id' => $booking->id,
        'parcel_id' => $other->id,
        'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
        'direction' => PaymentDirection::Inbound,
        'due_stage' => PaymentDueStage::Claim,
        'payment_method' => PaymentMethod::Cash,
        'amount' => '800.00',
    ]);
    $otherReference = $booking->paymentReferences()->create([
        'purpose' => PaymentPurpose::DeferredCodReimbursement,
        'submitted_by_user_id' => $store->owner->user_id,
        'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => PaymentMethod::Cash,
        'amount' => '800.00',
        'currency' => 'PHP',
        'status' => PaymentStatus::Confirmed,
        'submitted_at' => now(),
        'verified_at' => now(),
    ]);
    PaymentAllocation::factory()->create([
        'payment_reference_id' => $otherReference->id,
        'payment_obligation_id' => $otherObligation->id,
        'amount' => '800.00',
    ]);
    $record->update(['status' => DeferredCodStatus::Reimbursed]);

    $resource = $this->withToken(bookingActor($booking->shopper->user))
        ->getJson("/api/v1/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod")
        ->assertOk();

    expect($resource->json('data.reimbursement_breakdown.is_satisfied'))->toBeFalse()
        ->and($resource->json('data.reimbursement_breakdown.allocated_amount'))->toBe('0.00');
});

it('keeps legacy records cash-capable without synthesizing digital terms or duplicate principal obligations', function (): void {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 1,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Received,
        'is_cod' => true,
        'cod_amount' => '500.00',
    ]);
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '500.00',
        'max_coverage' => '500.00',
        'status' => DeferredCodStatus::PaidByStore,
        'accepted_at' => now()->subDay(),
        'paid_by_store_at' => now(),
    ]);
    PaymentObligation::factory()->create([
        'booking_id' => $booking->id,
        'parcel_id' => $parcel->id,
        'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
        'direction' => PaymentDirection::Inbound,
        'due_stage' => PaymentDueStage::Claim,
        'payment_method' => null,
        'amount' => '500.00',
        'source_key' => "phase1-backfill:deferred-cod:{$record->id}",
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-legacy-cash')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => 'cash',
        ])->assertOk()->assertJsonPath('data.status', 'reimbursed');

    expect($parcel->paymentObligations()->where('obligation_type', PaymentObligationType::DeferredCodReimbursement)->count())->toBe(1)
        ->and($record->fresh()->currency)->toBeNull()
        ->and($record->fresh()->reimbursement_method)->toBe(PaymentMethod::Cash);
});

it('requires a new phase six allocation plan for an old principal-only digital reference', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();
    $record->paymentReferences()->create([
        'booking_id' => $booking->id,
        'purpose' => PaymentPurpose::DeferredCodReimbursement,
        'submitted_by_user_id' => $booking->shopper->user_id,
        'payment_method' => PaymentMethod::Gcash,
        'amount' => '800.00',
        'expected_amount' => '800.00',
        'currency' => 'PHP',
        'external_reference' => 'OLD-PRINCIPAL-ONLY',
        'status' => PaymentStatus::Submitted,
        'submitted_at' => now()->subHour(),
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-old-confirm')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => 'gcash',
            'external_reference' => 'OLD-PRINCIPAL-ONLY',
        ])->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_REIMBURSEMENT_REQUIRED');

    expect($record->fresh()->reimbursement_method)->toBeNull();
});

it('grandfathers reimbursed legacy records that predate allocation evidence', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();
    $record->update(['status' => DeferredCodStatus::Reimbursed, 'reimbursed_at' => now()]);
    CourierSettlement::query()->create([
        'parcel_id' => $parcel->id,
        'status' => CourierSettlementStatus::LegacyGrandfathered,
        'funding_source' => CourierSettlementFundingSource::LegacyUnspecified,
        'expected_cod_amount' => $parcel->cod_amount,
        'currency' => $booking->currency,
    ]);
    $store->settings()->update(['current_parcel_count' => 1]);
    $credential = ClaimCredential::create([
        'parcel_id' => $parcel->id,
        'token_hash' => hash('sha256', Str::random(64)),
        'generation' => 1,
        'status' => ClaimCredentialStatus::Active,
        'generated_at' => now(),
        'expires_at' => now()->addMinutes(10),
    ]);
    $verification = ClaimVerification::create([
        'claim_credential_id' => $credential->id,
        'parcel_id' => $parcel->id,
        'store_id' => $store->id,
        'verified_by_store_owner_profile_id' => $store->owner->id,
        'request_id' => Str::uuid(),
        'result' => ClaimVerificationResult::Valid,
        'verified_at' => now(),
        'expires_at' => now()->addMinutes(2),
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-legacy-claim')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verification->id}/complete")
        ->assertOk();

    expect($parcel->fresh()->status)->toBe(ParcelStatus::Claimed);
});

it('blocks claim release when a phase six reimbursement lacks parcel-scoped allocation evidence', function (): void {
    [$store, $booking, $parcel, $record] = phaseSixReimbursement();
    $record->update([
        'reimbursement_method' => PaymentMethod::Cash,
        'status' => DeferredCodStatus::Reimbursed,
        'reimbursed_at' => now(),
    ]);
    $store->settings()->update(['current_parcel_count' => 1]);
    $credential = ClaimCredential::create([
        'parcel_id' => $parcel->id,
        'token_hash' => hash('sha256', Str::random(64)),
        'generation' => 1,
        'status' => ClaimCredentialStatus::Active,
        'generated_at' => now(),
        'expires_at' => now()->addMinutes(10),
    ]);
    $verification = ClaimVerification::create([
        'claim_credential_id' => $credential->id,
        'parcel_id' => $parcel->id,
        'store_id' => $store->id,
        'verified_by_store_owner_profile_id' => $store->owner->id,
        'request_id' => Str::uuid(),
        'result' => ClaimVerificationResult::Valid,
        'verified_at' => now(),
        'expires_at' => now()->addMinutes(2),
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase6-claim-defense')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verification->id}/complete")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_REIMBURSEMENT_REQUIRED');

    expect($parcel->fresh()->status)->toBe(ParcelStatus::Received);
});
