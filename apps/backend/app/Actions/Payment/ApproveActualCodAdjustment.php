<?php

namespace App\Actions\Payment;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\AdjustmentStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\PaymentAdjustment;
use App\Models\PaymentObligation;
use App\Models\User;
use App\Services\Payment\ActualCodAdjustmentCalculator;
use App\Services\Payment\ReconcilePaymentAdjustments;
use App\Support\Money;

final class ApproveActualCodAdjustment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly ActualCodAdjustmentCalculator $calculator,
        private readonly ReconcilePaymentAdjustments $reconcile,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(User $actor, Booking $booking, PaymentAdjustment $adjustment, string $key): PaymentAdjustment
    {
        $participantUserIds = [$booking->shopper->user_id, $booking->store->owner->user_id];

        /** @var PaymentAdjustment $result */
        $result = $this->idempotency->model($actor, 'payment.adjustment.approve', $key, [
            'booking_id' => $booking->id, 'payment_adjustment_id' => $adjustment->id,
        ], function () use ($actor, $booking, $adjustment): PaymentAdjustment {
            $locked = Booking::query()->with(['store.owner.user', 'shopper.user'])->lockForUpdate()->findOrFail($booking->id);
            $record = $locked->paymentAdjustments()->with('parcel')->lockForUpdate()->findOrFail($adjustment->id);
            if ($record->status === AdjustmentStatus::ShopperApproved || $record->status === AdjustmentStatus::Resolved) {
                return $record;
            }
            if (! in_array($record->status, [AdjustmentStatus::Proposed, AdjustmentStatus::Disputed], true) || ! $record->parcel) {
                throw new BusinessRuleException('PAYMENT_ADJUSTMENT_INVALID_TRANSITION', 'This adjustment cannot be approved.', 409);
            }

            $calculation = $this->calculator->calculate($record->parcel, (string) $record->revised_cod_amount, (string) $record->revised_digital_cod_amount, (string) $record->revised_cash_cod_amount);
            foreach ($calculation['deltas'] as $component => $delta) {
                if ($delta === 0) {
                    continue;
                }
                $method = $component === 'cash_principal' ? PaymentMethod::Cash : $record->parcel->digital_payment_provider;
                PaymentObligation::query()->firstOrCreate(['source_key' => "v2:adjustment:{$record->id}:{$component}"], [
                    'booking_id' => $locked->id,
                    'parcel_id' => $record->parcel_id,
                    'payment_adjustment_id' => $record->id,
                    'obligation_type' => $delta > 0 ? PaymentObligationType::Adjustment : PaymentObligationType::Refund,
                    'direction' => $delta > 0 ? PaymentDirection::Inbound : PaymentDirection::Outbound,
                    'due_stage' => PaymentDueStage::AdjustmentResolution,
                    'payment_method' => $method,
                    'payment_receiver_snapshot_id' => $method === PaymentMethod::Cash ? null : $locked->paymentReceiverSnapshots()->where('provider', $method)->value('id'),
                    'amount' => Money::formatCents(abs($delta)),
                    'currency' => $locked->currency,
                ]);
            }
            $record->update(['status' => AdjustmentStatus::ShopperApproved, 'approved_at' => now()]);
            $this->reconcile->handle($locked);
            $this->activity->handle($locked, $actor, 'payment.adjustment.approved', metadata: [
                'payment_adjustment_id' => $record->id, 'parcel_id' => $record->parcel_id,
            ], notifications: [[
                'user' => $locked->store->owner->user,
                'title' => 'COD adjustment approved',
                'message' => 'The COD adjustment was approved. Settle its payment obligations before receipt.',
            ]]);

            return $record->fresh();
        }, $participantUserIds);

        return $result->loadCount('evidence')->load('obligations.allocations');
    }
}
