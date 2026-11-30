<?php

namespace App\Enums;

enum PaymentDirection: string
{
    case Inbound = 'inbound';
    case Outbound = 'outbound';
}
