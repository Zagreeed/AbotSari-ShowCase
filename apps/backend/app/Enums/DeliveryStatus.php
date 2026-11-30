<?php

namespace App\Enums;

enum DeliveryStatus: string
{
    case Pending = 'pending';
    case Sent = 'sent';
    case Suppressed = 'suppressed';
    case Failed = 'failed';
}
