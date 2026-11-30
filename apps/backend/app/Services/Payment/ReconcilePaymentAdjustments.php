<?php

namespace App\Services\Payment;

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\PaymentDirection;
use App\Models\Booking;
use App\Models\PaymentAdjustment;

final class ReconcilePaymentAdjustments
{
    public function __construct(private readonly PaymentObligationSatisfaction $satisfaction) {}

    public function handle(Booking $booking): void
    {
        $adjustments = $booking->paymentAdjustments()
            ->with(['paymentReference', 'obligations.allocations'])
            ->whereNotIn('status', [AdjustmentStatus::Resolved, AdjustmentStatus::Cancelled])
            ->lockForUpdate()
            ->get();

        foreach ($adjustments as $adjustment) {
            if ($this->isSettled($booking, $adjustment)) {
                $adjustment->update(['status' => AdjustmentStatus::Resolved, 'resolved_at' => now()]);
            }
        }
    }

    private function isSettled(Booking $booking, PaymentAdjustment $adjustment): bool
    {
        if ($adjustment->adjustment_type === AdjustmentType::Underpayment && $adjustment->paymentReference) {
            return $booking->paymentObligations()
                ->with('allocations')
                ->where('direction', PaymentDirection::Inbound)
                ->where('payment_method', $adjustment->paymentReference->payment_method)
                ->get()
                ->every(fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) === 0);
        }

        if ($adjustment->adjustment_type === AdjustmentType::Overpayment) {
            $refunds = $adjustment->obligations->where('direction', PaymentDirection::Outbound);

            return $refunds->isNotEmpty()
                && $refunds->every(fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) === 0);
        }

        if (in_array($adjustment->adjustment_type, [AdjustmentType::CodIncrease, AdjustmentType::CodDecrease], true)
            && $adjustment->status === AdjustmentStatus::ShopperApproved) {
            return $adjustment->obligations->every(
                fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) === 0,
            );
        }

        return false;
    }
}
