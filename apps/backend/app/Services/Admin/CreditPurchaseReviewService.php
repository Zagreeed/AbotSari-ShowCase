<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Enums\CreditLedgerEntryType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\AdministratorProfile;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreCreditPurchase;

/**
 * Decides a legacy manual top-up: one submitted with a transfer reference before PayMongo checkout.
 * A purchase with a checkout session is PayMongo's to decide (SyncCreditPurchase), never an Administrator's.
 */
final class CreditPurchaseReviewService
{
    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    /** No checkout and a transfer reference: the same test SyncCreditPurchase and CancelCreditPurchase use. */
    private static function legacy(StoreCreditPurchase $purchase): bool
    {
        return ! $purchase->checkout_session_id && $purchase->paymentReferences()->exists();
    }

    public function confirm(AdministratorProfile $administrator, StoreCreditPurchase $purchase, string $key): StoreCreditPurchase
    {
        /** @var StoreCreditPurchase $result */
        $result = $this->idempotency->model($administrator->user, 'admin.credit-purchase.confirm', $key, ['purchase_id' => $purchase->id], function () use ($administrator, $purchase): StoreCreditPurchase {
            $locked = StoreCreditPurchase::query()->with(['store.owner.user', 'paymentReferences'])->lockForUpdate()->findOrFail($purchase->id);
            if (! self::legacy($locked) || ! in_array($locked->status, [CreditPurchaseStatus::Pending, CreditPurchaseStatus::Submitted], true)) {
                throw new BusinessRuleException('CREDIT_PURCHASE_INVALID_TRANSITION', 'This credit purchase cannot be confirmed.', 409);
            }
            $locked->update([
                'status' => CreditPurchaseStatus::Confirmed,
                'confirmed_by_administrator_profile_id' => $administrator->id,
                'confirmed_at' => now(),
                'failed_at' => null,
                'failure_reason' => null,
            ]);
            $locked->paymentReferences()->whereIn('status', [PaymentStatus::Pending->value, PaymentStatus::Submitted->value])->update([
                'status' => PaymentStatus::Confirmed->value,
                'verified_by_user_id' => $administrator->user_id,
                'verified_at' => now(),
            ]);
            StoreCreditLedgerEntry::firstOrCreate(
                ['source_key' => "credit-purchase:{$locked->id}"],
                [
                    'store_id' => $locked->store_id,
                    'store_credit_purchase_id' => $locked->id,
                    'actor_user_id' => $administrator->user_id,
                    'entry_type' => CreditLedgerEntryType::PurchaseCredit,
                    'delta' => $locked->parcel_credits,
                    'metadata' => ['plan_code' => $locked->plan_code],
                    'occurred_at' => now(),
                ],
            );
            $this->activity->audit($administrator->user, $locked, 'credit_purchase.confirmed', ['credits' => $locked->parcel_credits]);
            $this->activity->notify($locked->store->owner->user, 'credit_purchase.confirmed', 'Parcel credits added', "{$locked->parcel_credits} parcel credits were added to your store.", ['purchase_id' => $locked->id]);

            return $locked;
        });

        return StoreCreditPurchase::query()->with(['store', 'paymentReferences'])->findOrFail($result->id);
    }

    public function reject(AdministratorProfile $administrator, StoreCreditPurchase $purchase, string $reason, string $key): StoreCreditPurchase
    {
        /** @var StoreCreditPurchase $result */
        $result = $this->idempotency->model($administrator->user, 'admin.credit-purchase.reject', $key, ['purchase_id' => $purchase->id, 'reason' => $reason], function () use ($administrator, $purchase, $reason): StoreCreditPurchase {
            $locked = StoreCreditPurchase::query()->with('store.owner.user')->lockForUpdate()->findOrFail($purchase->id);
            if (! self::legacy($locked) || ! in_array($locked->status, [CreditPurchaseStatus::Pending, CreditPurchaseStatus::Submitted], true)) {
                throw new BusinessRuleException('CREDIT_PURCHASE_INVALID_TRANSITION', 'This credit purchase cannot be rejected.', 409);
            }
            $locked->update([
                'status' => CreditPurchaseStatus::Rejected,
                'failed_at' => now(),
                'failure_reason' => $reason,
            ]);
            $locked->paymentReferences()->whereIn('status', [PaymentStatus::Pending->value, PaymentStatus::Submitted->value])->update([
                'status' => PaymentStatus::Rejected->value,
                'verified_by_user_id' => $administrator->user_id,
                'rejected_at' => now(),
                'rejection_reason' => $reason,
            ]);
            $this->activity->audit($administrator->user, $locked, 'credit_purchase.rejected', ['reason' => $reason]);
            $this->activity->notify($locked->store->owner->user, 'credit_purchase.rejected', 'Credit purchase rejected', "Your parcel-credit purchase was rejected: {$reason}", ['purchase_id' => $locked->id]);

            return $locked;
        });

        return StoreCreditPurchase::query()->with(['store', 'paymentReferences'])->findOrFail($result->id);
    }
}
