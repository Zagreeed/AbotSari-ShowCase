<?php

namespace App\Enums;

enum AdjustmentStatus: string
{
    case Proposed = 'proposed';
    case ShopperApproved = 'shopper_approved';
    case ShopperRejected = 'shopper_rejected';
    case Resolved = 'resolved';
    case Cancelled = 'cancelled';
    case Disputed = 'disputed';
}
