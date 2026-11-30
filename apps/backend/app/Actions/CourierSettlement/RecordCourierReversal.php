<?php

namespace App\Actions\CourierSettlement;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\CourierSettlementEventType;
use App\Enums\CourierSettlementStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Services\Payment\CourierSettlementEvidence;
use Illuminate\Http\UploadedFile;

final class RecordCourierReversal
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly CourierSettlementEvidence $evidence, private readonly RecordBookingActivity $activity) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $reason, ?UploadedFile $image, string $key): CourierSettlement
    {
        $payload = ['booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'reason' => $reason, 'evidence_sha256' => $image ? hash_file('sha256', $image->getRealPath()) : null];
        /** @var CourierSettlement|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'courier_settlement.reversal', $key, $payload);
        if ($replayed) {
            return $replayed->load(['events', 'approvedAdjustment']);
        }

        $stagedEvidence = $this->evidence->stage($image);
        try {
            /** @var CourierSettlement $result */
            $result = $this->idempotency->model($owner->user, 'courier_settlement.reversal', $key, $payload, function () use ($owner, $booking, $parcel, $reason, $image, $stagedEvidence): CourierSettlement {
                $locked = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->lockForUpdate()->findOrFail($parcel->id);
                $settlement = CourierSettlement::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                if (! $settlement || $settlement->status !== CourierSettlementStatus::Refused || ! $settlement->paid_at) {
                    throw new BusinessRuleException('COURIER_SETTLEMENT_INVALID_TRANSITION', 'Only a paid-then-refused settlement may be reversed.', 409);
                }
                $settlement->update(['status' => CourierSettlementStatus::Reversed, 'reversed_at' => now(), 'lock_version' => $settlement->lock_version + 1]);
                $this->evidence->append($settlement, CourierSettlementEventType::ReversalRecorded, $owner->user, $reason, $stagedEvidence);
                $this->activity->handle($locked, $owner->user, 'courier_settlement.reversed', metadata: ['parcel_id' => $lockedParcel->id, 'courier_settlement_id' => $settlement->id, 'has_evidence' => $image !== null], notifications: [[
                    'user' => $locked->shopper->user, 'title' => 'Courier payment reversed', 'message' => "The courier payment for a parcel in booking #{$locked->id} was reversed. Any refund follows once the store confirms recovery.",
                ]]);

                return $settlement;
            });

            return $result->load(['events', 'approvedAdjustment']);
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }
}
