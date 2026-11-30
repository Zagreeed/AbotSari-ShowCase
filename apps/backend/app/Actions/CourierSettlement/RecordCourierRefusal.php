<?php

namespace App\Actions\CourierSettlement;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\CourierSettlementEventType;
use App\Enums\CourierSettlementStatus;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Services\Payment\CourierSettlementEvidence;
use App\Services\Payment\CourierSettlementService;
use Illuminate\Http\UploadedFile;

final class RecordCourierRefusal
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly CourierSettlementService $service, private readonly CourierSettlementEvidence $evidence, private readonly RecordBookingActivity $activity) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $reason, ?UploadedFile $image, string $key): CourierSettlement
    {
        $payload = ['booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'reason' => $reason, 'evidence_sha256' => $image ? hash_file('sha256', $image->getRealPath()) : null];
        /** @var CourierSettlement|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'courier_settlement.refusal', $key, $payload);
        if ($replayed) {
            return $replayed->load(['events', 'approvedAdjustment']);
        }

        $stagedEvidence = $this->evidence->stage($image);
        try {
            /** @var CourierSettlement $result */
            $result = $this->idempotency->model($owner->user, 'courier_settlement.refusal', $key, $payload, function () use ($owner, $booking, $parcel, $reason, $image, $stagedEvidence): CourierSettlement {
                $locked = Booking::query()->with(['store.settings', 'shopper.user'])->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->lockForUpdate()->findOrFail($parcel->id);
                $settlement = CourierSettlement::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $deferred = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $lockedParcel->setRelation('deferredCodRecord', $deferred);
                $locked->paymentObligations()->where(fn ($q) => $q->whereNull('parcel_id')->orWhere('parcel_id', $lockedParcel->id))->lockForUpdate()->get();
                $locked->paymentDisputes()->where(fn ($q) => $q->whereNull('parcel_id')->orWhere('parcel_id', $lockedParcel->id))->lockForUpdate()->get();
                if ($locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Pending || ! $lockedParcel->is_cod || ($settlement && $settlement->status !== CourierSettlementStatus::Paid)) {
                    throw new BusinessRuleException('COURIER_SETTLEMENT_INVALID_TRANSITION', 'Courier refusal cannot be recorded in the current state.', 409);
                }
                $settlement ??= CourierSettlement::query()->create([
                    'parcel_id' => $lockedParcel->id, 'status' => CourierSettlementStatus::Refused,
                    'funding_source' => $this->service->fundingSource($lockedParcel), 'expected_cod_amount' => $lockedParcel->cod_amount,
                    'currency' => $locked->currency, 'refused_at' => now(),
                ]);
                if ($settlement->status === CourierSettlementStatus::Paid) {
                    $settlement->update(['status' => CourierSettlementStatus::Refused, 'refused_at' => now(), 'lock_version' => $settlement->lock_version + 1]);
                } else {
                    $settlement->update(['refused_at' => now()]);
                }
                $paidBeforeRefusal = $settlement->paid_at !== null;
                $this->service->expireParcel($locked, $lockedParcel);
                if (! $paidBeforeRefusal) {
                    $this->service->createRefunds($locked, $lockedParcel, $settlement, true);
                    $this->service->cancelDeferred($lockedParcel);
                }
                $this->evidence->append($settlement, CourierSettlementEventType::RefusalRecorded, $owner->user, $reason, $stagedEvidence);
                $this->service->finalizeBooking($locked);
                $this->activity->handle($locked, $owner->user, 'courier_settlement.refused', metadata: ['parcel_id' => $lockedParcel->id, 'courier_settlement_id' => $settlement->id, 'paid_before_refusal' => $paidBeforeRefusal, 'has_evidence' => $image !== null], notifications: [[
                    'user' => $locked->shopper->user, 'title' => 'Courier refused the parcel', 'message' => 'The affected parcel was expired and its settlement consequences were recorded.',
                ]]);

                return $settlement;
            });

            return $result->load(['events', 'approvedAdjustment']);
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }
}
