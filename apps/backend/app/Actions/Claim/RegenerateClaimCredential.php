<?php

namespace App\Actions\Claim;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\ClaimCredential;
use App\Models\Parcel;
use App\Models\User;

final class RegenerateClaimCredential
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity, private IssueClaimCredential $issuer) {}

    public function handle(User $shopper, Booking $booking, Parcel $parcel, string $key): ClaimCredential
    {
        /** @var ClaimCredential $credential */
        $credential = $this->idempotency->model($shopper, 'claim.regenerate', $key, ['booking_id' => $booking->id, 'parcel_id' => $parcel->id], function () use ($shopper, $booking, $parcel): ClaimCredential {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Received) {
                throw new BusinessRuleException('CLAIM_QR_NOT_READY', 'A claim credential is not available for this booking.', 409);
            }
            $recent = $lockedParcel->claimCredentials()->where('generation', '>', 1)->where('generated_at', '>=', now()->subHour())->count();
            if ($recent >= (int) config('booking.claim_regenerations_per_hour')) {
                throw new BusinessRuleException('CLAIM_QR_RATE_LIMITED', 'The claim credential regeneration limit has been reached.', 429);
            }
            $credential = $this->issuer->handle($lockedParcel);
            $this->activity->handle($locked, $shopper, 'claim_qr.regenerated', null, null, ['parcel_id' => $lockedParcel->id, 'generation' => $credential->generation], [
                ['user' => $locked->store->owner->user, 'title' => 'Claim QR regenerated', 'message' => 'The shopper regenerated the claim credential.'],
            ]);

            return $credential;
        });

        return $credential;
    }
}
