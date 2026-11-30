<?php

namespace App\Enums;

enum AdjustmentType: string
{
    case CodIncrease = 'cod_increase';
    case CodDecrease = 'cod_decrease';
    case Underpayment = 'underpayment';
    case Overpayment = 'overpayment';
    case Refund = 'refund';
    case CourierRefusal = 'courier_refusal';
}
