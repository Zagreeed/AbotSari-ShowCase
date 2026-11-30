<?php

namespace App\Actions\Claim;

use App\Enums\BookingStatus;
use App\Enums\ClaimCredentialStatus;
use App\Enums\ClaimVerificationResult;
use App\Enums\ParcelStatus;
use App\Models\AuditLog;
use App\Models\ClaimCredential;
use App\Models\ClaimVerification;
use App\Models\StoreOwnerProfile;
use App\Services\Payment\CourierSettlementEligibility;
use Illuminate\Support\Str;

final class VerifyClaimCredential
{
    public function __construct(private readonly CourierSettlementEligibility $eligibility) {}

    public function handle(StoreOwnerProfile $owner, string $payload): ?ClaimVerification
    {
        if (! str_starts_with($payload, 'abotsari_claim:v1:') || strlen($payload) > 200) {
            $this->audit($owner, 'failed');

            return null;
        }

        $credential = ClaimCredential::query()->where('token_hash', hash('sha256', $payload))
            ->with(['parcel.booking.store.owner', 'parcel.booking.shopper.user'])->first();
        if (! $credential || $credential->parcel->booking->store->store_owner_profile_id !== $owner->id) {
            $this->audit($owner, 'failed');

            return null;
        }
        $parcel = $credential->parcel;
        $booking = $parcel->booking;
        $latestGeneration = (int) $parcel->claimCredentials()->max('generation');
        $valid = $credential->status === ClaimCredentialStatus::Active
            && ! $credential->expires_at->isPast()
            && $credential->generation === $latestGeneration
            && $booking->status === BookingStatus::Active
            && $parcel->status === ParcelStatus::Received
            && $booking->shopper->user->is_active;
        if (! $valid) {
            $this->audit($owner, 'failed');

            return null;
        }

        $verification = ClaimVerification::create([
            'claim_credential_id' => $credential->id,
            'parcel_id' => $parcel->id,
            'store_id' => $booking->store_id,
            'verified_by_store_owner_profile_id' => $owner->id,
            'request_id' => (string) Str::uuid(),
            'result' => ClaimVerificationResult::Valid,
            'verified_at' => now(),
            'expires_at' => now()->addMinutes((int) config('booking.claim_verification_ttl_minutes')),
        ]);
        $verification->setAttribute('release_eligibility', $this->eligibility->forRelease($booking, $parcel));
        $this->audit($owner, 'success', $booking->id, $parcel->id);

        return $verification;
    }

    private function audit(StoreOwnerProfile $owner, string $outcome, ?int $bookingId = null, ?int $parcelId = null): void
    {
        AuditLog::create([
            'actor_user_id' => $owner->user_id,
            'subject_type' => StoreOwnerProfile::class,
            'subject_id' => $owner->id,
            'action' => 'claim.verify',
            'outcome' => $outcome,
            'metadata' => $bookingId ? ['booking_id' => $bookingId, 'parcel_id' => $parcelId] : ['reason' => 'invalid_scan'],
            'occurred_at' => now(),
        ]);
    }
}
