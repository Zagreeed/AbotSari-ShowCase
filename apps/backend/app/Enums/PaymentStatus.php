<?php

namespace App\Enums;

enum PaymentStatus: string
{
    case Pending = 'pending';
    case Submitted = 'submitted';
    case CashDue = 'cash_due';
    case Confirmed = 'confirmed';
    case Rejected = 'rejected';
    // A cash placeholder replaced by the recorded settlement. Nobody rejected it, so the shopper never sees it.
    case Superseded = 'superseded';
}
