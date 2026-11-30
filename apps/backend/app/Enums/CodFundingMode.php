<?php

namespace App\Enums;

enum CodFundingMode: string
{
    case None = 'none';
    case Cash = 'cash';
    case Digital = 'digital';
    case Mixed = 'mixed';
    case LegacyUnspecified = 'legacy_unspecified';
}
