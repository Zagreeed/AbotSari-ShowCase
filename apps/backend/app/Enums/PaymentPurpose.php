<?php

namespace App\Enums;

enum PaymentPurpose: string
{
    case ServiceFee = 'service_fee';
    case BookingPayment = 'booking_payment';
    case CodPrefunding = 'cod_prefunding';
    case DeferredCodReimbursement = 'deferred_cod_reimbursement';
    case Refund = 'refund';
    case Adjustment = 'adjustment';
    case CreditPurchase = 'credit_purchase';
}
