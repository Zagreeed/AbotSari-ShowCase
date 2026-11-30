<?php

namespace App\Actions\Claim;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\ClaimCredentialStatus;
use App\Enums\ClaimVerificationResult;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\ClaimCredential;
use App\Models\ClaimVerification;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Models\StoreSetting;
use App\Services\Payment\CourierSettlementEligibility;
use Carbon\CarbonInterface;

final class CompleteClaimVerification
{
    public function __construct(
        private RunIdempotently $idempotency,
        private RecordBookingActivity $activity,
        private CourierSettlementEligibility $eligibility,
    ) {}

    public function handle(StoreOwnerProfile $owner, ClaimVerification $verification, string $key): ClaimVerification
    {
        /** @var ClaimVerification $result */
        $result = $this->idempotency->model($owner->user, 'claim.complete', $key, ['verification_id' => $verification->id], function () use ($owner, $verification): ClaimVerification {
            $probe = ClaimVerification::query()->findOrFail($verification->id);
            $bookingId = Parcel::query()->whereKey($probe->parcel_id)->value('booking_id');
            $booking = Booking::query()->lockForUpdate()->findOrFail($bookingId);
            $parcel = Parcel::query()->lockForUpdate()->findOrFail($probe->parcel_id);
            CourierSettlement::query()->where('parcel_id', $parcel->id)->lockForUpdate()->first();
            DeferredCodRecord::query()->where('parcel_id', $parcel->id)->lockForUpdate()->first();
            $releaseEligibility = $this->eligibility->forRelease($booking, $parcel, true);
            $settings = StoreSetting::query()->where('store_id', $booking->store_id)->lockForUpdate()->firstOrFail();
            $credential = ClaimCredential::query()->whereKey($probe->claim_credential_id)->lockForUpdate()->firstOrFail();
            $lockedVerification = ClaimVerification::query()->lockForUpdate()->findOrFail($verification->id);

            if ($lockedVerification->verified_by_store_owner_profile_id !== $owner->id
                || $lockedVerification->result !== ClaimVerificationResult::Valid
                || $lockedVerification->completed_at
                || ! $lockedVerification->expires_at) {
                throw new BusinessRuleException('CLAIM_VERIFICATION_INVALID', 'The claim verification is invalid or expired.', 409);
            }
            // Its own code: the owner's recovery is a fresh scan of the same QR, not a dead end.
            if ($lockedVerification->expires_at->isPast()) {
                throw new BusinessRuleException('CLAIM_VERIFICATION_EXPIRED', 'The claim verification expired. Scan the pickup QR again.', 409);
            }
            $latestGeneration = (int) ClaimCredential::query()->where('parcel_id', $parcel->id)->max('generation');
            if ($booking->status !== BookingStatus::Active
                || $parcel->status !== ParcelStatus::Received
                || ! $booking->shopper->user->is_active
                || ! $booking->store->owner->user->is_active
                || $credential->status !== ClaimCredentialStatus::Active
                || $credential->expires_at->isPast()
                || $credential->generation !== $latestGeneration) {
                throw new BusinessRuleException('CLAIM_VERIFICATION_INVALID', 'The claim verification is invalid or expired.', 409);
            }
            if (! $releaseEligibility['is_eligible']) {
                $reasons = $releaseEligibility['blocking_reasons'];
                $code = match (true) {
                    in_array('deferred_cod_reimbursement_required', $reasons, true) => 'DEFERRED_COD_REIMBURSEMENT_REQUIRED',
                    in_array('courier_settlement_required', $reasons, true) => 'COURIER_SETTLEMENT_REQUIRED',
                    in_array('unresolved_refund', $reasons, true) => 'COURIER_SETTLEMENT_REFUND_UNRESOLVED',
                    in_array('payment_dispute_gate_blocked', $reasons, true) => 'PAYMENT_DISPUTE_GATE_BLOCKED',
                    in_array('service_fee_payment_required', $reasons, true) => 'SERVICE_FEE_PAYMENT_REQUIRED',
                    default => 'CLAIM_RELEASE_INELIGIBLE',
                };
                throw new BusinessRuleException($code, 'The parcel is not eligible for release.', 409);
            }
            if ($settings->current_parcel_count < 1) {
                throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'The held parcel capacity is inconsistent.', 409);
            }

            $now = now();
            $credential->update(['status' => ClaimCredentialStatus::Used, 'used_at' => $now]);
            $lockedVerification->update(['result' => ClaimVerificationResult::Completed, 'completed_at' => $now]);
            $parcel->update(['status' => ParcelStatus::Claimed, 'released_by_store_owner_profile_id' => $owner->id, 'claimed_at' => $now]);
            $settings->decrement('current_parcel_count');
            // The last claim completes the booking, and that push already tells the shopper.
            $completes = ! $booking->parcels()->whereKeyNot($parcel->id)->whereNotIn('status', [ParcelStatus::Claimed, ParcelStatus::Expired])->exists();
            $this->activity->handle($booking, $owner->user, 'parcel.claimed', 'received', 'claimed', ['parcel_id' => $parcel->id], $completes ? [] : [
                ['user' => $booking->shopper->user, 'title' => 'Parcel claimed', 'message' => 'Your parcel was released successfully.'],
            ]);
            $this->finishIfTerminal($booking, $owner, $now);

            return $lockedVerification;
        });

        $result->load(['parcel.booking']);
        $result->setAttribute('release_eligibility', ['is_eligible' => true, 'blocking_reasons' => []]);

        return $result;
    }

    private function finishIfTerminal(Booking $booking, StoreOwnerProfile $owner, CarbonInterface $now): void
    {
        $parcels = $booking->parcels()->orderBy('id')->lockForUpdate()->get(['id', 'status']);

        if ($parcels->contains(fn (Parcel $parcel): bool => ! in_array($parcel->status, [ParcelStatus::Claimed, ParcelStatus::Expired], true))) {
            return;
        }
        $claimed = $parcels->contains(fn (Parcel $parcel): bool => $parcel->status === ParcelStatus::Claimed);
        $booking->update($claimed
            ? ['status' => BookingStatus::Completed, 'completed_at' => $now]
            : ['status' => BookingStatus::Expired, 'expired_at' => $now]);
        $this->activity->handle($booking, $owner->user, 'booking.completed', 'active', 'completed', notifications: [
            ['user' => $booking->shopper->user, 'title' => 'Booking completed', 'message' => "Booking #{$booking->id} is complete. Thank you for using AbotSari. How was {$booking->store->name}?"],
        ]);
    }
}
