<?php

namespace App\Enums;

enum ParcelStatus: string
{
    case Pending = 'pending';
    case Received = 'received';
    case Claimed = 'claimed';
    case Expired = 'expired';
}
