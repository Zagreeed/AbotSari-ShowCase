<?php

namespace App\Services\Payment;

use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;

final class CreatePreActivationRefundObligations
{
    public function handle(Booking $booking): void
    {
        $allocations = PaymentAllocation::query()
            ->with(['obligation', 'paymentReference'])
            ->whereHas('obligation', fn ($obligations) => $obligations->where('booking_id', $booking->id)->where('direction', PaymentDirection::Inbound))
            ->whereHas('paymentReference', fn ($references) => $references->where('status', PaymentStatus::Confirmed))
            ->lockForUpdate()
            ->get();

        foreach ($allocations as $allocation) {
            PaymentObligation::query()->firstOrCreate(
                ['source_key' => "v2:refund:allocation:{$allocation->id}"],
                [
                    'booking_id' => $booking->id,
                    'parcel_id' => $allocation->obligation->parcel_id,
                    'payment_adjustment_id' => null,
                    'obligation_type' => PaymentObligationType::Refund,
                    'direction' => PaymentDirection::Outbound,
                    'due_stage' => PaymentDueStage::AdjustmentResolution,
                    'payment_method' => $allocation->obligation->payment_method,
                    'payment_receiver_snapshot_id' => $allocation->obligation->payment_receiver_snapshot_id,
                    'amount' => $allocation->amount,
                    'currency' => $allocation->currency,
                ],
            );
        }
    }
}
