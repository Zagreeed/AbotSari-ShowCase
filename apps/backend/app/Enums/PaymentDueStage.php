<?php

namespace App\Enums;

enum PaymentDueStage: string
{
    case Activation = 'activation';
    case Claim = 'claim';
    case AdjustmentResolution = 'adjustment_resolution';
}
