<?php

namespace App\Actions\CourierSettlement;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\CourierSettlementEventType;
use App\Enums\CourierSettlementStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Services\Payment\CourierSettlementEvidence;
use App\Services\Payment\CourierSettlementService;
use Illuminate\Http\UploadedFile;

final class RecordCourierRecovery
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly CourierSettlementService $service, private readonly CourierSettlementEvidence $evidence, private readonly RecordBookingActivity $activity) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $reason, ?UploadedFile $image, string $key): CourierSettlement
    {
        $payload = ['booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'reason' => $reason, 'evidence_sha256' => $image ? hash_file('sha256', $image->getRealPath()) : null];
        /** @var CourierSettlement|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'courier_settlement.recovery', $key, $payload);
        if ($replayed) {
            return $replayed->load(['events', 'approvedAdjustment']);
        }

        $stagedEvidence = $this->evidence->stage($image);
        try {
            /** @var CourierSettlement $result */
            $result = $this->idempotency->model($owner->user, 'courier_settlement.recovery', $key, $payload, function () use ($owner, $booking, $parcel, $reason, $image, $stagedEvidence): CourierSettlement {
                $locked = Booking::query()->with(['store.settings', 'shopper.user'])->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->lockForUpdate()->findOrFail($parcel->id);
                $settlement = CourierSettlement::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $deferred = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $lockedParcel->setRelation('deferredCodRecord', $deferred);
                $locked->paymentObligations()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->get();
                if (! $settlement || $settlement->status !== CourierSettlementStatus::Reversed) {
                    throw new BusinessRuleException('COURIER_SETTLEMENT_INVALID_TRANSITION', 'Only a reversed settlement may be recovered.', 409);
                }
                $settlement->update(['status' => CourierSettlementStatus::Recovered, 'recovered_at' => now(), 'lock_version' => $settlement->lock_version + 1]);
                $this->service->createRefunds($locked, $lockedParcel, $settlement, false);
                $this->service->cancelDeferred($lockedParcel);
                $this->evidence->append($settlement, CourierSettlementEventType::RecoveryConfirmed, $owner->user, $reason, $stagedEvidence);
                $this->activity->handle($locked, $owner->user, 'courier_settlement.recovered', metadata: ['parcel_id' => $lockedParcel->id, 'courier_settlement_id' => $settlement->id, 'has_evidence' => $image !== null], notifications: [[
                    'user' => $locked->shopper->user, 'title' => 'Courier funds recovered', 'message' => 'The parcel principal refund is now eligible for settlement.',
                ]]);

                return $settlement;
            });

            return $result->load(['events', 'approvedAdjustment']);
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }
}
