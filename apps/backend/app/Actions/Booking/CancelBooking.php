<?php

namespace App\Actions\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\User;
use App\Services\Booking\BookingCredentialService;
use App\Services\Booking\CancelPaymentRequiredBooking;

final class CancelBooking
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity, private BookingCredentialService $credentials, private CancelPaymentRequiredBooking $cancelAccepted) {}

    public function handle(User $shopper, Booking $booking, string $reason, string $key): Booking
    {
        /** @var Booking $result */
        $result = $this->idempotency->model($shopper, 'booking.cancel', $key, ['booking_id' => $booking->id, 'reason' => $reason], function () use ($shopper, $booking, $reason): Booking {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            if (! in_array($locked->status, [BookingStatus::Pending, BookingStatus::PaymentRequired], true)) {
                throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Only pending or payment-required bookings may be cancelled.', 409);
            }
            if ($locked->status === BookingStatus::PaymentRequired) {
                return $this->cancelAccepted->handle($locked, $shopper, $reason);
            }
            $this->credentials->invalidate($locked, 'cancelled', $shopper);
            $locked->update(['status' => BookingStatus::Cancelled, 'cancellation_reason' => $reason, 'cancelled_at' => now()]);
            $this->activity->handle($locked, $shopper, 'booking.cancelled', 'pending', 'cancelled', ['reason' => $reason], [
                ['user' => $locked->store->owner->user, 'title' => 'Booking cancelled', 'message' => 'The shopper cancelled a booking.'],
            ]);

            return $locked;
        });

        return $result->load(['store.settings', 'parcels.deferredCodRecord', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences']);
    }
}
