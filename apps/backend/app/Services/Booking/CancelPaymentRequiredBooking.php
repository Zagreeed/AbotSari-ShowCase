<?php

namespace App\Services\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\User;
use App\Services\Payment\CreatePreActivationRefundObligations;

final class CancelPaymentRequiredBooking
{
    public function __construct(
        private readonly ReleaseBookingReservation $reservations,
        private readonly BookingCredentialService $credentials,
        private readonly CreatePreActivationRefundObligations $refunds,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(Booking $booking, ?User $actor, string $reason, string $eventType = 'booking.cancelled'): Booking
    {
        $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
        if ($locked->status !== BookingStatus::PaymentRequired) {
            return $locked;
        }
        $this->reservations->handle($locked);
        $this->credentials->invalidate($locked, $reason, $actor);
        $locked->paymentReferences()
            ->whereIn('status', [PaymentStatus::Pending, PaymentStatus::Submitted, PaymentStatus::CashDue])
            ->lockForUpdate()
            ->get()
            ->each->update([
                'status' => PaymentStatus::Rejected,
                'rejection_reason' => $reason,
                'rejected_at' => now(),
            ]);
        $this->refunds->handle($locked);
        $locked->update([
            'status' => BookingStatus::Cancelled,
            'cancellation_reason' => $reason,
            'cancelled_at' => now(),
            'payment_review_paused_at' => null,
            'payment_review_reference_id' => null,
        ]);
        $this->activity->handle(
            $locked,
            $actor,
            $eventType,
            BookingStatus::PaymentRequired->value,
            BookingStatus::Cancelled->value,
            ['reason' => $reason],
            $this->notifications($locked, $actor, $eventType),
        );

        return $locked;
    }

    /**
     * Every caller funnels through here (shopper cancel, payment deadline, second rejected
     * correction), so whoever did not act is told once.
     *
     * @return list<array{user: User, title: string, message: string}>
     */
    private function notifications(Booking $booking, ?User $actor, string $eventType): array
    {
        $shopper = $booking->shopper->user;
        $owner = $booking->store->owner->user;
        [$title, $shopperMessage, $ownerMessage] = match ($eventType) {
            'booking.payment_expired' => ['Booking expired', "Booking #{$booking->id} expired because payment was not completed in time.", "Booking #{$booking->id} expired because the shopper did not pay in time."],
            'booking.payment_correction_rejected' => ['Booking cancelled', "Booking #{$booking->id} was cancelled because the corrected payment could not be verified.", "Booking #{$booking->id} was cancelled after the corrected payment was rejected."],
            default => ['Booking cancelled', "Booking #{$booking->id} was cancelled.", "Booking #{$booking->id} was cancelled by the shopper."],
        };

        return array_values(array_filter([
            $actor?->is($shopper) ? null : ['user' => $shopper, 'title' => $title, 'message' => $shopperMessage],
            $actor?->is($owner) ? null : ['user' => $owner, 'title' => $title, 'message' => $ownerMessage],
        ]));
    }
}
