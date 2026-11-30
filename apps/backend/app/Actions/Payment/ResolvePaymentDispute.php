<?php

namespace App\Actions\Payment;

use App\Actions\Booking\ActivateBookingIfReady;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\BookingStatus;
use App\Enums\DisputeResolutionDisposition;
use App\Enums\DisputeStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\PaymentDispute;
use App\Models\User;

final class ResolvePaymentDispute
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly ApproveActualCodAdjustment $approveAdjustment,
        private readonly RecordBookingActivity $activity,
        private readonly ActivateBookingIfReady $activation,
    ) {}

    public function handle(User $administrator, PaymentDispute $dispute, DisputeResolutionDisposition $disposition, string $notes, string $key): PaymentDispute
    {
        /** @var PaymentDispute $result */
        $result = $this->idempotency->model($administrator, 'payment.dispute.resolve', $key, [
            'payment_dispute_id' => $dispute->id, 'disposition' => $disposition->value, 'notes' => $notes,
        ], function () use ($administrator, $dispute, $disposition, $notes, $key): PaymentDispute {
            $locked = PaymentDispute::query()->with(['booking.shopper.user', 'booking.store.owner.user', 'adjustment'])->lockForUpdate()->findOrFail($dispute->id);
            if ($locked->status === DisputeStatus::Resolved) {
                return $locked;
            }
            if ($locked->status !== DisputeStatus::Open) {
                throw new BusinessRuleException('PAYMENT_DISPUTE_INVALID_TRANSITION', 'Only an open dispute may be resolved.', 409);
            }
            $adjustment = $locked->adjustment;
            $unresolvedAdjustment = $adjustment && ! in_array($adjustment->status, [AdjustmentStatus::Resolved, AdjustmentStatus::Cancelled], true);
            $isVarianceAdjustment = $adjustment && in_array($adjustment->adjustment_type, [AdjustmentType::Underpayment, AdjustmentType::Overpayment], true);
            if ($unresolvedAdjustment && $disposition === DisputeResolutionDisposition::ResolveOnly && ! $isVarianceAdjustment) {
                throw new BusinessRuleException('PAYMENT_DISPUTE_DISPOSITION_INVALID', 'A linked unresolved adjustment must be approved or cancelled.', 422);
            }
            if (! $unresolvedAdjustment && $disposition !== DisputeResolutionDisposition::ResolveOnly) {
                throw new BusinessRuleException('PAYMENT_DISPUTE_DISPOSITION_INVALID', 'Only resolve_only is valid without an unresolved adjustment.', 422);
            }

            if ($unresolvedAdjustment && $disposition === DisputeResolutionDisposition::ApproveAdjustment) {
                if ($isVarianceAdjustment) {
                    throw new BusinessRuleException('PAYMENT_DISPUTE_DISPOSITION_INVALID', 'Payment variance adjustments may be retained with resolve_only or cancelled.', 422);
                }
                $this->approveAdjustment->handle($administrator, $locked->booking, $adjustment, $key.':adjustment');
            } elseif ($unresolvedAdjustment && $disposition === DisputeResolutionDisposition::CancelAdjustment) {
                $adjustment->obligations()->lockForUpdate()->update(['voided_at' => now()]);
                $adjustment->update(['status' => AdjustmentStatus::Cancelled, 'resolved_at' => now()]);
            } elseif ($unresolvedAdjustment) {
                $adjustment->update([
                    'status' => $adjustment->adjustment_type === AdjustmentType::Overpayment
                        ? AdjustmentStatus::ShopperApproved
                        : AdjustmentStatus::Proposed,
                ]);
            }

            $locked->update([
                'status' => DisputeStatus::Resolved,
                'resolved_by_administrator_profile_id' => $administrator->administratorProfile->id,
                'resolution_notes' => $notes,
                'resolution_disposition' => $disposition,
                'resolved_at' => now(),
            ]);
            if ($locked->booking->status === BookingStatus::PaymentRequired) {
                $this->activation->handle($locked->booking);
            }
            $this->activity->handle($locked->booking, $administrator, 'payment.dispute.resolved', metadata: [
                'payment_dispute_id' => $locked->id, 'disposition' => $disposition->value,
            ], notifications: [
                ['user' => $locked->booking->shopper->user, 'title' => 'Payment dispute resolved', 'message' => 'An administrator resolved the payment dispute with workflow instructions.'],
                ['user' => $locked->booking->store->owner->user, 'title' => 'Payment dispute resolved', 'message' => 'An administrator resolved the payment dispute with workflow instructions.'],
            ]);

            return $locked;
        });

        return $result->load('evidence');
    }
}
