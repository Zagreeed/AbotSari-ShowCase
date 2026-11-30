<?php

namespace App\Enums;

enum BookingStatus: string
{
    case Pending = 'pending';
    case PaymentRequired = 'payment_required';
    case Active = 'active';
    case Completed = 'completed';
    case Declined = 'declined';
    case Cancelled = 'cancelled';
    case Expired = 'expired';

    /** @return list<self> Statuses a booking never leaves. */
    public static function terminal(): array
    {
        return [self::Completed, self::Declined, self::Cancelled, self::Expired];
    }
}
