<?php

namespace App\Actions\Payment;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\PaymentAdjustmentEvidence;
use App\Models\StoreOwnerProfile;
use App\Services\Files\PrivateImageStorage;
use App\Services\Payment\ActualCodAdjustmentCalculator;
use App\Support\Money;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class ProposeActualCodAdjustment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly ActualCodAdjustmentCalculator $calculator,
        private readonly PrivateImageStorage $images,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $actual, string $digital, string $cash, string $reason, ?UploadedFile $evidence, string $key): PaymentAdjustment
    {
        $evidenceHash = $evidence ? hash_file('sha256', $evidence->getRealPath()) : null;
        $payload = [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'actual' => $actual,
            'digital' => $digital, 'cash' => $cash, 'reason' => $reason, 'evidence_sha256' => $evidenceHash,
        ];
        /** @var PaymentAdjustment|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'payment.adjustment.propose', $key, $payload);
        if ($replayed) {
            return $replayed->loadCount('evidence')->load('obligations.allocations');
        }

        $stagedEvidence = $evidence ? StagedPrivateUpload::image($this->images, $evidence, 'payment-adjustment-evidence') : null;
        try {
            /** @var PaymentAdjustment $result */
            $result = $this->idempotency->model($owner->user, 'payment.adjustment.propose', $key, $payload, function () use ($owner, $booking, $parcel, $actual, $digital, $cash, $reason, $stagedEvidence): PaymentAdjustment {
                $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->lockForUpdate()->findOrFail($parcel->id);
                if ($locked->payment_workflow_version < 2 || $locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Pending || ! $lockedParcel->is_cod) {
                    throw new BusinessRuleException('ACTUAL_COD_ADJUSTMENT_UNAVAILABLE', 'Actual COD may be adjusted only for an active workflow-v2 COD parcel pending receipt.', 409);
                }
                if ($lockedParcel->paymentAdjustments()->whereNotIn('status', [AdjustmentStatus::Resolved, AdjustmentStatus::Cancelled])->lockForUpdate()->exists()) {
                    throw new BusinessRuleException('ACTUAL_COD_ADJUSTMENT_PENDING', 'This parcel already has an unresolved adjustment.', 409);
                }
                $calculation = $this->calculator->calculate($lockedParcel, $actual, $digital, $cash);
                $file = $stagedEvidence?->persist($owner->user_id);
                $adjustment = $locked->paymentAdjustments()->create([
                    'parcel_id' => $lockedParcel->id,
                    'created_by_user_id' => $owner->user_id,
                    'adjustment_type' => $calculation['actual_cents'] >= Money::toCents((string) $lockedParcel->cod_amount) ? AdjustmentType::CodIncrease : AdjustmentType::CodDecrease,
                    'status' => AdjustmentStatus::Proposed,
                    'original_cod_amount' => $lockedParcel->cod_amount,
                    'revised_cod_amount' => Money::formatCents($calculation['actual_cents']),
                    'revised_digital_cod_amount' => Money::formatCents($calculation['digital_cents']),
                    'revised_cash_cod_amount' => Money::formatCents($calculation['cash_cents']),
                    'revised_conversion_rate' => $lockedParcel->cod_conversion_rate,
                    'revised_conversion_fee' => Money::formatCents($calculation['conversion_fee_cents']),
                    'reason' => $reason,
                    'proposed_at' => now(),
                ]);
                if ($file) {
                    PaymentAdjustmentEvidence::query()->create([
                        'payment_adjustment_id' => $adjustment->id,
                        'submitted_by_user_id' => $owner->user_id,
                        'private_file_id' => $file->id,
                        'submitted_at' => now(),
                    ]);
                }
                $this->activity->handle($locked, $owner->user, 'payment.adjustment.proposed', metadata: [
                    'payment_adjustment_id' => $adjustment->id, 'parcel_id' => $lockedParcel->id, 'has_evidence' => $file !== null,
                ], notifications: [[
                    'user' => $locked->shopper->user,
                    'title' => 'COD adjustment needs approval',
                    'message' => 'The store proposed an actual COD adjustment for your parcel.',
                ]]);

                return $adjustment;
            });

            return $result->loadCount('evidence')->load('obligations.allocations');
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }
}
