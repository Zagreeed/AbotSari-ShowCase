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
use App\Models\StoreOwnerProfile;
use App\Services\Payment\AllocatePaymentAttempt;
use App\Services\Payment\DeferredCodReimbursement;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Support\Money;

/**
 * Collects a claim-settled booking's cash service fee at the counter on its own. A deferred
 * parcel's reimbursement normally carries it, but a prepaid parcel claimed first has no
 * reimbursement to ride on, and without this its release would wait on a fee nothing can collect.
 */
final class ConfirmClaimFeeCash
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly DeferredCodReimbursement $reimbursement,
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly AllocatePaymentAttempt $allocator,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, string $key): Booking
    {
        /** @var Booking $result */
        $result = $this->idempotency->model($owner->user, 'payment.claim-fee.cash-confirm', $key, [
            'booking_id' => $booking->id,
        ], function () use ($owner, $booking): Booking {
            $locked = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($booking->id);
            $fee = $locked->status === BookingStatus::Active ? $this->reimbursement->bookingServiceFee($locked, true) : null;
            if (! $fee) {
                throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'No service fee is waiting to be collected at the counter.', 409);
            }
            $amount = Money::formatCents($this->satisfaction->outstandingCents($fee));

            $reference = $locked->paymentReferences()->create([
                'purpose' => PaymentPurpose::ServiceFee,
                'submitted_by_user_id' => $owner->user_id,
                'verified_by_user_id' => $owner->user_id,
                'payment_method' => PaymentMethod::Cash,
                'amount' => $amount,
                'expected_amount' => $amount,
                'variance_amount' => '0.00',
                'currency' => $locked->currency,
                'status' => PaymentStatus::CashDue,
                'submitted_at' => now(),
            ]);
            $reference->allocationIntents()->create([
                'payment_obligation_id' => $fee->id,
                'amount' => $amount,
                'currency' => $reference->currency,
            ]);
            $this->allocator->handle($reference);
            $reference->update(['status' => PaymentStatus::Confirmed, 'verified_at' => now()]);

            $this->activity->handle($locked, $owner->user, 'payment.claim_fee.confirmed', metadata: [
                'payment_reference_id' => $reference->id,
            ], notifications: [[
                'user' => $locked->shopper->user,
                'title' => 'Service fee recorded',
                'message' => 'The store recorded your service fee, paid in cash.',
            ]]);

            return $locked;
        });

        return $result->fresh(['store.settings', 'shopper.user', 'parcels.deferredCodRecord', 'parcels.courierSettlement', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences']);
    }
}
