<?php

namespace App\Actions\Credit;

use App\Enums\CreditPurchaseStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\StoreCreditPurchase;
use App\Services\Payment\PayMongoCheckout;
use App\Support\Money;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Asks PayMongo what happened to a waiting purchase's checkout. The app's return from the browser
 * proves nothing; only this check confirms a payment. If PayMongo can't be reached the stored state stands.
 */
final class SyncCreditPurchase
{
    public function __construct(private readonly PayMongoCheckout $paymongo, private readonly ConfirmCreditPurchase $confirm) {}

    /** A start that never got a checkout this long after it began died mid-request; nothing can be paid on it. */
    private const STALE_START_MINUTES = 5;

    /**
     * Fails a waiting purchase that never got a checkout. Nothing can be paid on it, and left alone it
     * would hold the store's one open top-up forever. True when it was failed. A legacy manual top-up
     * also has no checkout, but it carries a transfer reference: money may have moved, so it waits for
     * an Administrator's confirm or reject instead.
     *
     * ponytail: fixed window; SubmitCreditPurchase's PayMongo call gives up after 20s, so 5 minutes is never a live start.
     */
    public static function failStaleStart(StoreCreditPurchase $purchase): bool
    {
        $began = $purchase->submitted_at ?? $purchase->created_at;
        if ($purchase->status !== CreditPurchaseStatus::Pending || $purchase->checkout_session_id || ! $began?->lt(now()->subMinutes(self::STALE_START_MINUTES))
            || $purchase->paymentReferences()->exists()) {
            return false;
        }
        // Conditional, like SubmitCreditPurchase: a session attached meanwhile keeps it payable.
        $failed = StoreCreditPurchase::query()->whereKey($purchase->id)->where('status', CreditPurchaseStatus::Pending)->whereNull('checkout_session_id')->whereDoesntHave('paymentReferences')
            ->update(['status' => CreditPurchaseStatus::Failed, 'failed_at' => now(), 'failure_reason' => 'Checkout could not be started.']);
        $purchase->refresh();

        return $failed > 0;
    }

    public function handle(StoreCreditPurchase $purchase): StoreCreditPurchase
    {
        self::failStaleStart($purchase);

        // Any purchase with a session is checked, not only a waiting one: a payment that lands on a
        // cancelled or failed purchase still has to become credits.
        if ($purchase->status === CreditPurchaseStatus::Confirmed || ! $purchase->checkout_session_id) {
            return $purchase;
        }

        try {
            $session = $this->paymongo->retrieve($purchase->checkout_session_id);
        } catch (BusinessRuleException) {
            return $purchase;
        }

        $expected = Money::toCents((string) $purchase->amount);
        foreach ((array) ($session['payments'] ?? []) as $payment) {
            $attributes = (array) ($payment['attributes'] ?? []);
            if (($attributes['status'] ?? null) !== 'paid') {
                continue;
            }
            if ((int) ($attributes['amount'] ?? 0) !== $expected) {
                Log::critical('paymongo.checkout.amount_mismatch', ['purchase_id' => $purchase->id, 'payment_id' => $payment['id'] ?? null]);

                continue;
            }

            return $this->confirm->handle($purchase, (string) $payment['id'], $attributes['source']['type'] ?? null);
        }

        if (($session['status'] ?? null) === 'expired' && $purchase->status === CreditPurchaseStatus::Pending) {
            DB::transaction(function () use ($purchase): void {
                $locked = StoreCreditPurchase::query()->lockForUpdate()->findOrFail($purchase->id);
                if ($locked->status === CreditPurchaseStatus::Pending) {
                    $locked->update(['status' => CreditPurchaseStatus::Cancelled, 'failed_at' => now(), 'failure_reason' => 'The checkout was closed before payment.']);
                }
            });

            return $purchase->refresh();
        }

        return $purchase;
    }
}
