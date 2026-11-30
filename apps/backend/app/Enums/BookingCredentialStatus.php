<?php

namespace App\Enums;

enum BookingCredentialStatus: string
{
    case Active = 'active';
    case Used = 'used';
    case Expired = 'expired';
    case Invalidated = 'invalidated';
}
