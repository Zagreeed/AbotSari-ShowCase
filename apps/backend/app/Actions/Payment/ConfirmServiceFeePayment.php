<?php

namespace App\Actions\Payment;

use App\Actions\Booking\ActivateBookingIfReady;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\PaymentReference;
use App\Models\User;
use App\Services\Payment\AllocatePaymentAttempt;
use App\Services\Payment\ClaimConfirmedPaymentReference;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Services\Payment\ReconcilePaymentAdjustments;

final class ConfirmServiceFeePayment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly RecordBookingActivity $activity,
        private readonly AllocatePaymentAttempt $allocations,
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly ActivateBookingIfReady $activation,
        private readonly ClaimConfirmedPaymentReference $referenceClaim,
        private readonly ReconcilePaymentAdjustments $adjustments,
    ) {}

    public function handle(User $actor, PaymentReference $payment, string $key): PaymentReference
    {
        /** @var PaymentReference $result */
        $result = $this->idempotency->model($actor, 'payment.booking.confirm', $key, ['payment_reference_id' => $payment->id], function () use ($actor, $payment): PaymentReference {
            $bookingId = PaymentReference::query()->whereKey($payment->id)->value('booking_id');
            $booking = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($bookingId);
            $attempt = PaymentReference::query()->lockForUpdate()->findOrFail($payment->id);
            if ($attempt->status === PaymentStatus::Confirmed) {
                return $attempt;
            }
            $isLegacyServiceFee = $booking->payment_workflow_version < 2 && $attempt->purpose === PaymentPurpose::ServiceFee;
            $isAdjustmentPayment = $booking->status === BookingStatus::Active && $attempt->purpose === PaymentPurpose::Adjustment;
            if (! $isLegacyServiceFee && $booking->status !== BookingStatus::PaymentRequired && ! $isAdjustmentPayment) {
                throw new BusinessRuleException('PAYMENT_INVALID_TRANSITION', 'Payments cannot be confirmed after the booking payment window closes.', 409);
            }
            if (! $isLegacyServiceFee && $attempt->payment_method === PaymentMethod::Cash && $booking->payment_due_at?->isPast()) {
                throw new BusinessRuleException('PAYMENT_DEADLINE_EXPIRED', 'Cash payment confirmation is no longer available.', 409);
            }
            if (! in_array($attempt->status, [PaymentStatus::Submitted, PaymentStatus::CashDue], true)) {
                throw new BusinessRuleException('PAYMENT_INVALID_TRANSITION', 'Only submitted or cash-due payments may be confirmed.', 409);
            }

            if (! $isLegacyServiceFee) {
                $this->allocations->handle($attempt);
                $this->referenceClaim->handle($attempt->fresh(['booking']));
            }
            $attempt->update([
                'status' => PaymentStatus::Confirmed,
                'verified_by_user_id' => $actor->id,
                'verified_at' => now(),
                'rejection_reason' => null,
                'rejected_at' => null,
            ]);
            if (! $isLegacyServiceFee) {
                $this->adjustments->handle($booking);
            }
            $obligations = $isLegacyServiceFee ? collect() : $this->satisfaction->activationObligations($booking, true);
            if ($isAdjustmentPayment) {
                $this->activity->handle($booking, $actor, 'payment.adjustment.confirmed', metadata: [
                    'payment_reference_id' => $attempt->id,
                    'payment_method' => $attempt->payment_method->value,
                ], notifications: [[
                    'user' => $booking->shopper->user,
                    'title' => 'Adjustment payment confirmed',
                    'message' => 'The store confirmed your adjustment payment.',
                ]]);

                return $attempt;
            }
            $nextReview = $this->satisfaction->reviewPausingReference($booking, $obligations);
            $deadlineUpdates = $this->reviewDeadlineUpdates($booking, $nextReview !== null);
            $booking->update([
                'payment_status' => $isLegacyServiceFee || $this->satisfaction->serviceFeeSatisfied($obligations) ? PaymentStatus::Confirmed : $booking->payment_status,
                'payment_review_paused_at' => $nextReview ? ($booking->payment_review_paused_at ?? now()) : null,
                'payment_review_reference_id' => $nextReview?->id,
                ...$deadlineUpdates,
            ]);
            $activated = $isLegacyServiceFee ? $booking->fresh() : $this->activation->handle($booking);
            $this->activity->handle($booking, $actor, 'payment.reference.confirmed', metadata: [
                'payment_reference_id' => $attempt->id,
                'payment_method' => $attempt->payment_method->value,
                'booking_activated' => $activated->status->value === 'active',
            ], notifications: [[
                'user' => $booking->shopper->user,
                'title' => 'Payment confirmed',
                // Activation sends no push of its own, so this one carries it.
                'message' => $activated->status->value === 'active'
                    ? "Payment confirmed. Booking #{$booking->id} is now active."
                    : 'The store confirmed your booking payment.',
            ]]);

            return $attempt;
        });

        return $result;
    }

    /** @return array<string, mixed> */
    private function reviewDeadlineUpdates(Booking $booking, bool $reviewContinues): array
    {
        if ($reviewContinues || $booking->payment_review_paused_at === null) {
            return [];
        }

        $seconds = (int) max(0, $booking->payment_review_paused_at->diffInSeconds(now()));
        if ($booking->payment_correction_due_at?->isFuture()) {
            return ['payment_correction_due_at' => $booking->payment_correction_due_at->addSeconds($seconds)];
        }

        return $booking->payment_due_at
            ? ['payment_due_at' => $booking->payment_due_at->addSeconds($seconds)]
            : [];
    }
}
