<?php

namespace App\Actions\CourierSettlement;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\CourierSettlementEventType;
use App\Enums\CourierSettlementStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Services\Payment\CourierSettlementEvidence;
use App\Services\Payment\CourierSettlementService;
use App\Support\Money;
use Illuminate\Http\UploadedFile;

final class RecordCourierPayment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly CourierSettlementService $settlements,
        private readonly CourierSettlementEvidence $evidence,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $actual, ?string $notes, ?UploadedFile $image, string $key): CourierSettlement
    {
        $payload = [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'actual_cod_amount' => $actual,
            'notes' => $notes, 'evidence_sha256' => $image ? hash_file('sha256', $image->getRealPath()) : null,
        ];
        /** @var CourierSettlement|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'courier_settlement.payment', $key, $payload);
        if ($replayed) {
            return $replayed->load(['events', 'approvedAdjustment']);
        }

        $stagedEvidence = $this->evidence->stage($image);
        try {
            /** @var CourierSettlement $result */
            $result = $this->idempotency->model($owner->user, 'courier_settlement.payment', $key, $payload, function () use ($owner, $booking, $parcel, $actual, $notes, $image, $stagedEvidence): CourierSettlement {
                $locked = Booking::query()->with(['store.settings', 'shopper.user'])->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->with('deferredCodRecord')->lockForUpdate()->findOrFail($parcel->id);
                $existing = CourierSettlement::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $deferred = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                $locked->paymentObligations()->where(fn ($q) => $q->whereNull('parcel_id')->orWhere('parcel_id', $lockedParcel->id))->lockForUpdate()->get();
                $locked->paymentDisputes()->where(fn ($q) => $q->whereNull('parcel_id')->orWhere('parcel_id', $lockedParcel->id))->lockForUpdate()->get();

                if ($existing || $locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Pending || ! $lockedParcel->is_cod) {
                    throw new BusinessRuleException('COURIER_SETTLEMENT_INVALID_TRANSITION', 'Courier payment cannot be recorded in the current state.', 409);
                }
                $adjustment = $this->settlements->approvedAdjustment($lockedParcel, $actual);
                $settlement = CourierSettlement::query()->create([
                    'parcel_id' => $lockedParcel->id,
                    'status' => CourierSettlementStatus::Paid,
                    'funding_source' => $this->settlements->fundingSource($lockedParcel),
                    'expected_cod_amount' => $lockedParcel->cod_amount,
                    'actual_cod_amount' => Money::formatCents(Money::toCents($actual)),
                    'effective_cod_amount' => Money::formatCents(Money::toCents($actual)),
                    'currency' => $locked->currency,
                    'approved_adjustment_id' => $adjustment?->id,
                    'paid_at' => now(),
                ]);
                if ($deferred && $deferred->accepted_at) {
                    if ($deferred->status !== DeferredCodStatus::Pending) {
                        throw new BusinessRuleException('COURIER_SETTLEMENT_INVALID_TRANSITION', 'Deferred COD is not awaiting courier payment.', 409);
                    }
                    $deferred->update(['status' => DeferredCodStatus::PaidByStore, 'paid_by_store_at' => now(), 'reimbursement_due_at' => now()->addDays(7)]);
                }
                $this->evidence->append($settlement, CourierSettlementEventType::PaymentConfirmed, $owner->user, $notes, $stagedEvidence);
                $this->activity->handle($locked, $owner->user, 'courier_settlement.paid', metadata: ['parcel_id' => $lockedParcel->id, 'courier_settlement_id' => $settlement->id, 'has_evidence' => $image !== null], notifications: [[
                    'user' => $locked->shopper->user, 'title' => 'Courier payment confirmed', 'message' => 'The store recorded courier payment for your parcel.',
                ]]);

                return $settlement;
            });

            return $result->load(['events', 'approvedAdjustment']);
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }
}
