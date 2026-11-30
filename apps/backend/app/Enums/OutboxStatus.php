<?php

namespace App\Enums;

enum OutboxStatus: string
{
    case Pending = 'pending';
    case Processing = 'processing';
    case Processed = 'processed';
    case Failed = 'failed';
    case DeadLetter = 'dead_letter';
    case Cancelled = 'cancelled';
}
