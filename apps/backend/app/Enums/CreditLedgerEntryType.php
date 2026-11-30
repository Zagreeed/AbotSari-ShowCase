<?php

namespace App\Enums;

enum CreditLedgerEntryType: string
{
    case PurchaseCredit = 'purchase_credit';
    case ParcelDebit = 'parcel_debit';
    case AdjustmentCredit = 'adjustment_credit';
    case AdjustmentDebit = 'adjustment_debit';
    case Reversal = 'reversal';
    // Granted once at approval by the pricing policy. Kept apart from PurchaseCredit (the
    // platform's only revenue) and AdjustmentCredit (manual corrections) so unpaid promotional
    // credits stay distinguishable in the ledger.
    case WelcomeCredit = 'welcome_credit';
}
