<?php

namespace App\Enums;

enum ClaimVerificationResult: string
{
    case Valid = 'valid';
    case Invalid = 'invalid';
    case Completed = 'completed';
}
