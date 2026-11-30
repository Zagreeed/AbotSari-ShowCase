<?php

namespace App\Actions\Payment;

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
use App\Services\Booking\CancelPaymentRequiredBooking;
use App\Services\Payment\PaymentObligationSatisfaction;

final class RejectServiceFeePayment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly RecordBookingActivity $activity,
        private readonly CancelPaymentRequiredBooking $cancelBooking,
        private readonly PaymentObligationSatisfaction $satisfaction,
    ) {}

    public function handle(User $actor, PaymentReference $payment, string $reason, string $key): PaymentReference
    {
        /** @var PaymentReference $result */
        $result = $this->idempotency->model($actor, 'payment.booking.reject', $key, ['payment_reference_id' => $payment->id, 'reason' => $reason], function () use ($actor, $payment, $reason): PaymentReference {
            $bookingId = PaymentReference::query()->whereKey($payment->id)->value('booking_id');
            $booking = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($bookingId);
            $attempts = $booking->paymentReferences()->lockForUpdate()->get();
            $attempt = $attempts->firstWhere('id', $payment->id) ?? throw new BusinessRuleException('PAYMENT_NOT_FOUND', 'The payment attempt is unavailable.', 404);
            if ($attempt->status === PaymentStatus::Rejected && $attempt->rejection_reason === $reason) {
                return $attempt;
            }
            $isAdjustmentPayment = $booking->status === BookingStatus::Active && $attempt->purpose === PaymentPurpose::Adjustment;
            if (($booking->status !== BookingStatus::PaymentRequired && ! $isAdjustmentPayment) || $attempt->payment_method === PaymentMethod::Cash || $attempt->status !== PaymentStatus::Submitted) {
                throw new BusinessRuleException('PAYMENT_INVALID_TRANSITION', 'Only submitted digital booking payments may be rejected.', 409);
            }

            $hadPriorRejection = $attempts->contains(fn (PaymentReference $candidate): bool => $candidate->isReturnedProof());
            $attempt->update([
                'status' => PaymentStatus::Rejected,
                'verified_by_user_id' => $actor->id,
                'rejection_reason' => $reason,
                'rejected_at' => now(),
                'verified_at' => null,
            ]);

            if ($isAdjustmentPayment) {
                $this->activity->handle($booking, $actor, 'payment.adjustment.rejected', metadata: [
                    'payment_reference_id' => $attempt->id,
                    'reason' => $reason,
                ], notifications: [[
                    'user' => $booking->shopper->user,
                    'title' => 'Adjustment payment rejected',
                    'message' => 'Submit a corrected adjustment payment reference for review.',
                ]]);

                return $attempt;
            }

            if ($hadPriorRejection) {
                $this->cancelBooking->handle($booking, $actor, 'payment_expired', 'booking.payment_correction_rejected');
            } else {
                // The rejected provider is owed again with nothing in review, so this is normally
                // null: the correction window runs rather than sitting paused behind another wallet.
                $nextReview = $this->satisfaction->reviewPausingReference($booking, $this->satisfaction->activationObligations($booking, true));
                $booking->update([
                    'payment_status' => $booking->payment_method === $attempt->payment_method ? PaymentStatus::Rejected : $booking->payment_status,
                    'payment_correction_due_at' => now()->addMinutes((int) config('booking.payment_correction_minutes')),
                    'payment_review_paused_at' => $nextReview ? ($booking->payment_review_paused_at ?? now()) : null,
                    'payment_review_reference_id' => $nextReview?->id,
                ]);
                $this->activity->handle($booking, $actor, 'payment.reference.rejected', metadata: [
                    'payment_reference_id' => $attempt->id,
                    'reason' => $reason,
                    'correction_due_at' => $booking->payment_correction_due_at?->toIso8601String(),
                ], notifications: [[
                    'user' => $booking->shopper->user,
                    'title' => 'Payment correction required',
                    'message' => 'Submit one corrected payment reference before the correction deadline.',
                ]]);
            }

            return $attempt;
        });

        return $result;
    }
}
