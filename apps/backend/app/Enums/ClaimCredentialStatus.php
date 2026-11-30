<?php

namespace App\Enums;

enum ClaimCredentialStatus: string
{
    case Active = 'active';
    case Used = 'used';
    case Expired = 'expired';
    case Invalidated = 'invalidated';
}
