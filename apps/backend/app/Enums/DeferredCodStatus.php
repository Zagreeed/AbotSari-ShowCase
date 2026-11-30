<?php

namespace App\Enums;

enum DeferredCodStatus: string
{
    case Pending = 'pending';
    case PaidByStore = 'paid_by_store';
    case Reimbursed = 'reimbursed';
    case Defaulted = 'defaulted';
    case Cancelled = 'cancelled';
}
