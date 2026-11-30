<?php

namespace App\Enums;

enum PaymentTransition: string
{
    case Activation = 'activation';
    case Receipt = 'receipt';
    case Refund = 'refund';
    case Release = 'release';
}
