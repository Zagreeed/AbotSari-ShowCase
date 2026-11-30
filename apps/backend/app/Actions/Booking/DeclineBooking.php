<?php

namespace App\Actions\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\StoreOwnerProfile;
use App\Services\Booking\BookingCredentialService;

final class DeclineBooking
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity, private BookingCredentialService $credentials) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, string $reason, string $key, ?string $bookingQr = null): Booking
    {
        /** @var Booking $result */
        $result = $this->idempotency->model($owner->user, 'booking.decline', $key, ['booking_id' => $booking->id, 'reason' => $reason, 'booking_qr_hash' => $bookingQr ? hash('sha256', $bookingQr) : null], function () use ($owner, $booking, $reason, $bookingQr): Booking {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            if ($locked->status !== BookingStatus::Pending) {
                throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Only a pending booking may be declined.', 409);
            }
            $this->credentials->consumeForDecision($locked, $bookingQr, $owner->user);
            $locked->update(['status' => BookingStatus::Declined, 'decision_reason' => $reason, 'declined_at' => now()]);
            $this->activity->handle($locked, $owner->user, 'booking.declined', 'pending', 'declined', ['reason' => $reason], [
                ['user' => $locked->shopper->user, 'title' => 'Booking declined', 'message' => 'The store declined your booking.'],
            ]);

            return $locked;
        });

        return $result->load(['store.settings', 'shopper.user', 'parcels.deferredCodRecord']);
    }
}
