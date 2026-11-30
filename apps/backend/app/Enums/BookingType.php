<?php

namespace App\Enums;

enum BookingType: string
{
    case WalkIn = 'walk_in';
    case PreScheduled = 'pre_scheduled';
    case OnDemand = 'on_demand';

    /** A Walk-In is accepted or declined only by scanning the shopper's booking QR at the counter. */
    public function decisionRequiresBookingQr(): bool
    {
        return $this === self::WalkIn;
    }
}
