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
use App\Models\StoreOwnerProfile;
use App\Services\Payment\AllocatePaymentAttempt;
use App\Services\Payment\PaymentAllocationPlanner;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Services\Payment\ReconcilePaymentAdjustments;
use App\Support\Money;

final class ConfirmCashBookingPayment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly PaymentAllocationPlanner $planner,
        private readonly AllocatePaymentAttempt $allocator,
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly ReconcilePaymentAdjustments $adjustments,
        private readonly ActivateBookingIfReady $activation,
        private readonly RecordBookingActivity $activity,
    ) {}

    /** @param array<int, array{payment_obligation_id: int, amount: string}>|null $requestedAllocations */
    public function handle(StoreOwnerProfile $owner, Booking $booking, ?string $submittedAmount, ?array $requestedAllocations, string $key): Booking
    {
        /** @var Booking $result */
        $result = $this->idempotency->model($owner->user, 'payment.booking.cash-confirm', $key, [
            'booking_id' => $booking->id,
            'submitted_amount' => $submittedAmount,
            'allocations' => $requestedAllocations,
        ], function () use ($owner, $booking, $submittedAmount, $requestedAllocations): Booking {
            $locked = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($booking->id);
            $isAdjustmentPayment = $locked->status === BookingStatus::Active
                && $locked->paymentAdjustments()->where('status', 'shopper_approved')->exists();
            if ((! $isAdjustmentPayment && $locked->status !== BookingStatus::PaymentRequired)
                || ($locked->status === BookingStatus::PaymentRequired && $locked->payment_due_at?->isPast())) {
                throw new BusinessRuleException('PAYMENT_DEADLINE_EXPIRED', 'Cash confirmation is no longer available.', 409);
            }

            $plan = $this->planner->plan($locked, PaymentMethod::Cash, $submittedAmount, $requestedAllocations);
            $locked->paymentReferences()->where('payment_method', PaymentMethod::Cash)->where('status', PaymentStatus::CashDue)->lockForUpdate()->get()
                ->each(fn (PaymentReference $reference) => $reference->update(['status' => PaymentStatus::Superseded]));

            $attempt = $locked->paymentReferences()->create([
                'purpose' => $isAdjustmentPayment ? PaymentPurpose::Adjustment : PaymentPurpose::BookingPayment,
                'submitted_by_user_id' => $owner->user_id,
                'verified_by_user_id' => $owner->user_id,
                'payment_method' => PaymentMethod::Cash,
                'amount' => Money::formatCents($plan['submitted_cents']),
                'expected_amount' => Money::formatCents($plan['expected_cents']),
                'variance_amount' => Money::formatSignedCents($plan['variance_cents']),
                'currency' => $locked->currency,
                'status' => PaymentStatus::CashDue,
                'submitted_at' => now(),
            ]);
            foreach ($plan['allocations'] as $line) {
                $attempt->allocationIntents()->create([
                    'payment_obligation_id' => $line['payment_obligation_id'],
                    'amount' => Money::formatCents($line['amount_cents']),
                    'currency' => $locked->currency,
                ]);
            }

            $this->allocator->handle($attempt);
            $attempt->update(['status' => PaymentStatus::Confirmed, 'verified_at' => now()]);
            $this->adjustments->handle($locked);
            $obligations = $this->satisfaction->activationObligations($locked, true);
            if (! $isAdjustmentPayment) {
                // Clearing the cash can leave only wallet receipts already in review, so the pause
                // may begin here, now, never back at when those receipts were sent.
                $pausing = $this->satisfaction->reviewPausingReference($locked, $obligations);
                $locked->update([
                    'payment_status' => $this->satisfaction->serviceFeeSatisfied($obligations) ? PaymentStatus::Confirmed : $locked->payment_status,
                    'payment_review_paused_at' => $pausing ? ($locked->payment_review_paused_at ?? now()) : null,
                    'payment_review_reference_id' => $pausing?->id,
                ]);
            }
            $activated = $isAdjustmentPayment ? $locked->fresh() : $this->activation->handle($locked);
            $this->activity->handle($locked, $owner->user, 'payment.cash.confirmed', metadata: [
                'payment_reference_id' => $attempt->id,
                'variance_classification' => $plan['variance_cents'] <=> 0,
                'booking_activated' => $activated->status === BookingStatus::Active,
            ], notifications: [[
                'user' => $locked->shopper->user,
                'title' => 'Cash payment recorded',
                // An adjustment lands on an already-active booking, so only first activation says so.
                'message' => ! $isAdjustmentPayment && $activated->status === BookingStatus::Active
                    ? "Cash payment recorded. Booking #{$locked->id} is now active."
                    : 'The store recorded your cash booking payment.',
            ]]);

            return $activated;
        });

        return $result->load(['store.settings', 'shopper.user', 'parcels.deferredCodRecord', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences']);
    }
}
