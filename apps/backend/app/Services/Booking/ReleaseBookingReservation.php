<?php

namespace App\Services\Booking;

use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\StoreSetting;

final class ReleaseBookingReservation
{
    public function handle(Booking $booking): void
    {
        $count = $booking->parcels()->count();
        if ($count === 0) {
            return;
        }
        $settings = StoreSetting::query()->where('store_id', $booking->store_id)->lockForUpdate()->firstOrFail();
        if ((int) $settings->reserved_parcel_count < $count) {
            throw new BusinessRuleException('BOOKING_RESERVATION_INVALID', 'The booking capacity reservation is unavailable.', 409);
        }
        $settings->decrement('reserved_parcel_count', $count);
    }
}
