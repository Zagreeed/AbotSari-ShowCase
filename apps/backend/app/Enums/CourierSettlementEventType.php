<?php

namespace App\Enums;

enum CourierSettlementEventType: string
{
    case PaymentConfirmed = 'payment_confirmed';
    case RefusalRecorded = 'refusal_recorded';
    case ReversalRecorded = 'reversal_recorded';
    case RecoveryConfirmed = 'recovery_confirmed';
    case LegacyGrandfathered = 'legacy_grandfathered';
}
