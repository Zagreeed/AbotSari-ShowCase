<?php

namespace App\Actions\Credit;

use App\Enums\CreditPurchaseStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\StoreCreditPurchase;
use App\Services\Payment\PayMongoCheckout;

/**
 * Closes a waiting purchase's checkout so it can no longer be paid. PayMongo refuses while a payment
 * is paid or in progress, so a refused close is checked again and never reported as cancelled.
 */
final class CancelCreditPurchase
{
    public function __construct(private readonly PayMongoCheckout $paymongo, private readonly SyncCreditPurchase $sync) {}

    public function handle(StoreCreditPurchase $purchase): StoreCreditPurchase
    {
        $purchase = $this->sync->handle($purchase);
        if ($purchase->status !== CreditPurchaseStatus::Pending) {
            return $purchase;
        }
        if (! $purchase->checkout_session_id && $purchase->paymentReferences()->exists()) {
            throw new BusinessRuleException('CREDIT_PURCHASE_INVALID_TRANSITION', 'This top-up is waiting for AbotSari to check your transfer.', 409);
        }
        if (! $purchase->checkout_session_id) {
            throw new BusinessRuleException('CREDIT_PURCHASE_INVALID_TRANSITION', 'This top-up is still starting. Check it again in a moment.', 409);
        }

        $expired = $this->paymongo->expire($purchase->checkout_session_id);
        // An expired session reads back as cancelled; a paid one reads back as confirmed.
        $purchase = $this->sync->handle($purchase);
        if (! $expired && $purchase->status === CreditPurchaseStatus::Pending) {
            throw new BusinessRuleException('CREDIT_PAYMENT_IN_PROGRESS', 'A payment for this top-up is still in progress. Check it again in a moment.', 409);
        }

        return $purchase;
    }
}
