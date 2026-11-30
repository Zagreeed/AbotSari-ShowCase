<?php

namespace App\Enums;

enum CourierSettlementFundingSource: string
{
    case PrefundedCash = 'prefunded_cash';
    case PrefundedDigital = 'prefunded_digital';
    case PrefundedMixed = 'prefunded_mixed';
    case StoreDeferredCod = 'store_deferred_cod';
    case LegacyUnspecified = 'legacy_unspecified';
}
