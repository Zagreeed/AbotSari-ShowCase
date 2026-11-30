<?php

namespace App\Enums;

/** Delivery problems a Store Owner can report on an arriving parcel (UI spec SO-22). */
enum ParcelIssueType: string
{
    case CodAmountMismatch = 'cod_amount_mismatch';
    case WrongRecipientOrTracking = 'wrong_recipient_or_tracking';
    case TooLarge = 'too_large';
    case Damaged = 'damaged';
    case CourierRefused = 'courier_refused';
    case UnsupportedPayment = 'unsupported_payment';
    case Other = 'other';
}
