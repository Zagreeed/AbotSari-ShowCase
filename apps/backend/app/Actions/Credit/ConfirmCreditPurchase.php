<?php

namespace App\Actions\Credit;

use App\Actions\Notification\CreateNotification;
use App\Enums\CreditLedgerEntryType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreCreditPurchase;
use App\Services\AuditRecorder;
use App\Services\Payment\PayMongoCheckout;
use Illuminate\Support\Facades\DB;

/**
 * Adds a paid purchase's credits, once. A paid payment is confirmed whatever the purchase's status:
 * the money arrived, so the credits must too. The ledger's source_key keeps concurrent checks to one entry.
 */
final class ConfirmCreditPurchase
{
    public function __construct(private readonly AuditRecorder $audit, private readonly CreateNotification $notifications) {}

    public function handle(StoreCreditPurchase $purchase, string $paymentId, ?string $sourceType): StoreCreditPurchase
    {
        /** @var StoreCreditPurchase $confirmed */
        $confirmed = DB::transaction(function () use ($purchase, $paymentId, $sourceType): StoreCreditPurchase {
            $locked = StoreCreditPurchase::query()->with('store.owner.user')->lockForUpdate()->findOrFail($purchase->id);
            if ($locked->status === CreditPurchaseStatus::Confirmed) {
                return $locked;
            }
            $owner = $locked->store->owner->user;

            $locked->update(['status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => now(), 'failed_at' => null, 'failure_reason' => null]);
            // The session only offers GCash and Maya, so the source always maps; the credits never wait on it.
            $method = PayMongoCheckout::SOURCE_METHODS[$sourceType] ?? null;
            if ($method) {
                $locked->paymentReferences()->create([
                    'purpose' => PaymentPurpose::CreditPurchase,
                    'submitted_by_user_id' => $owner->id,
                    'payment_method' => $method,
                    'amount' => $locked->amount,
                    'currency' => $locked->currency,
                    'external_reference' => $paymentId,
                    'status' => PaymentStatus::Confirmed,
                    'submitted_at' => now(),
                    'verified_at' => now(),
                ]);
            }
            StoreCreditLedgerEntry::firstOrCreate(
                ['source_key' => "credit-purchase:{$locked->id}"],
                [
                    'store_id' => $locked->store_id,
                    'store_credit_purchase_id' => $locked->id,
                    'actor_user_id' => $owner->id,
                    'entry_type' => CreditLedgerEntryType::PurchaseCredit,
                    'delta' => $locked->parcel_credits,
                    'metadata' => ['plan_code' => $locked->plan_code],
                    'occurred_at' => now(),
                ],
            );
            $this->audit->record($owner, $locked, 'credit.purchase.confirmed', metadata: ['credits' => $locked->parcel_credits, 'provider_payment_id' => $paymentId, 'source_type' => $sourceType]);
            $this->notifications->handle($owner, 'credit_purchase.confirmed', 'Parcel credits added', "{$locked->parcel_credits} parcel credits were added to your store.", ['purchase_id' => $locked->id]);

            return $locked;
        });

        return $confirmed->load('paymentReferences');
    }
}
