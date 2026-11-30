<?php

namespace App\Actions\DeferredCod;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\DeferredCodStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;

final class MarkDeferredCodDefaulted
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $reason, string $key): DeferredCodRecord
    {
        /** @var DeferredCodRecord $result */
        $result = $this->idempotency->model($owner->user, 'deferred_cod.mark_defaulted', $key, [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'reason' => $reason,
        ], function () use ($owner, $booking, $parcel, $reason): DeferredCodRecord {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
            $record = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
            if (! $record || $record->status !== DeferredCodStatus::PaidByStore || ! $record->reimbursement_due_at || $record->reimbursement_due_at->isFuture()) {
                throw new BusinessRuleException('DEFERRED_COD_NOT_OVERDUE', 'Deferred COD can only be defaulted after its reimbursement deadline.', 409);
            }
            $record->update([
                'status' => DeferredCodStatus::Defaulted,
                'defaulted_at' => now(),
                'default_reason' => $reason,
            ]);
            $this->activity->handle($locked, $owner->user, 'deferred_cod.defaulted', 'paid_by_store', 'defaulted', ['parcel_id' => $lockedParcel->id, 'reason' => $reason], [
                ['user' => $locked->shopper->user, 'title' => 'Deferred COD overdue', 'message' => 'Your Deferred COD reimbursement was marked defaulted. Late reimbursement is still accepted.'],
            ]);

            return $record;
        }, participantUserIds: [(int) $booking->shopper->user_id]);

        return $result;
    }
}
