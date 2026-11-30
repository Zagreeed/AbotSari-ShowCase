<?php

namespace App\Actions\Credit;

use App\Actions\Support\RunIdempotently;
use App\Enums\CreditPurchaseStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\CreditPlan;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\AuditRecorder;
use App\Services\Payment\PayMongoCheckout;
use Illuminate\Support\Str;

/**
 * Starts a parcel-credit top-up: a waiting purchase plus the PayMongo checkout the owner pays on.
 * A replay returns the same purchase and checkout; credits only come from SyncCreditPurchase.
 */
final class SubmitCreditPurchase
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly PayMongoCheckout $paymongo,
        private readonly AuditRecorder $audit,
    ) {}

    public function handle(User $actor, Store $store, CreditPlan $plan, string $key): StoreCreditPurchase
    {
        if (! $this->paymongo->available()) {
            throw PayMongoCheckout::unavailable();
        }

        /** @var StoreCreditPurchase $purchase */
        $purchase = $this->idempotency->model($actor, 'credit.purchase', $key, ['store_id' => $store->id, 'plan_id' => $plan->id], function () use ($actor, $store, $plan): StoreCreditPurchase {
            // One open top-up per store, so a store never holds two payable checkouts. The actor's row
            // lock taken by RunIdempotently serializes this check, and the locking read sees the latest
            // commit (TiDB reads a plain SELECT at the transaction's start). A same-key replay never gets here.
            $open = $store->creditPurchases()->where('status', CreditPurchaseStatus::Pending)->lockForUpdate()->get()
                ->first(fn (StoreCreditPurchase $waiting): bool => ! SyncCreditPurchase::failStaleStart($waiting));
            if ($open) {
                throw new BusinessRuleException('CREDIT_PURCHASE_OPEN', "{$open->plan_name} #{$open->id} is still waiting for payment. Finish or cancel it first.", 409);
            }

            $purchase = StoreCreditPurchase::create([
                'store_id' => $store->id,
                'credit_plan_id' => $plan->id,
                'plan_code' => $plan->code,
                'plan_name' => $plan->name,
                'parcel_credits' => $plan->parcel_credits,
                'amount' => $plan->price,
                'currency' => $plan->currency,
                'status' => CreditPurchaseStatus::Pending,
                'client_request_id' => (string) Str::uuid(),
                'submitted_at' => now(),
            ]);
            $this->audit->record($actor, $purchase, 'credit.purchase.submitted', metadata: ['plan_code' => $plan->code]);

            return $purchase;
        });

        if ($purchase->status === CreditPurchaseStatus::Pending && ! $purchase->checkout_session_id) {
            try {
                $session = $this->paymongo->create($purchase, $actor);
            } catch (BusinessRuleException $exception) {
                // Conditional: a concurrent replay may already have attached a payable session.
                StoreCreditPurchase::query()->whereKey($purchase->id)->where('status', CreditPurchaseStatus::Pending)->whereNull('checkout_session_id')
                    ->update(['status' => CreditPurchaseStatus::Failed, 'failed_at' => now(), 'failure_reason' => 'Checkout could not be started.']);

                throw $exception;
            }

            // A concurrent replay may have attached its own session first. Keep that one and close
            // ours, so only one payable checkout exists for this purchase.
            // Pending too: a purchase failed meanwhile (its start timed out) must not get a live session.
            $attached = StoreCreditPurchase::query()->whereKey($purchase->id)->where('status', CreditPurchaseStatus::Pending)->whereNull('checkout_session_id')
                ->update(['checkout_session_id' => $session['id'], 'checkout_url' => $session['url']]);
            if ($attached === 0) {
                $this->paymongo->expire($session['id']);
            }
            $purchase->refresh();
        }

        return $purchase->load('paymentReferences');
    }
}
