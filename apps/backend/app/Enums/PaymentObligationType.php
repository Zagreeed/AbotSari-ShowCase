<?php

namespace App\Enums;

enum PaymentObligationType: string
{
    case ServiceFee = 'service_fee';
    case CodPrincipal = 'cod_principal';
    case CodConversionFee = 'cod_conversion_fee';
    case DeferredCodReimbursement = 'deferred_cod_reimbursement';
    case DeferredCodPremium = 'deferred_cod_premium';
    case Refund = 'refund';
    case Adjustment = 'adjustment';

    /**
     * The claim-stage obligations one Deferred-COD reimbursement settles together. Listed here so
     * the binder, the allocator, and the breakdown resource can never drift apart.
     *
     * These are all parcel-scoped. A claim-settled booking's cash service fee is claim-stage too
     * but belongs to the booking, not to a parcel, so it travels separately — see
     * `DeferredCodReimbursement::bookingServiceFee()`.
     *
     * @return list<self>
     */
    public static function deferredClaimSet(): array
    {
        return [self::DeferredCodReimbursement, self::CodConversionFee, self::DeferredCodPremium];
    }
}
