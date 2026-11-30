<?php

namespace App\Enums;

enum CourierSettlementStatus: string
{
    case Paid = 'paid';
    case Refused = 'refused';
    case Reversed = 'reversed';
    case Recovered = 'recovered';
    case LegacyGrandfathered = 'legacy_grandfathered';
}
