<?php

namespace App\Actions\Credit;

use App\Actions\Support\RunIdempotently;
use App\Enums\CreditLedgerEntryType;
use App\Enums\StoreApplicationStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreSetting;
use App\Models\User;
use App\Services\Admin\AdminActivityRecorder;

/**
 * Head office adds parcel credits to a store by hand. No money moves: the entry is an
 * `adjustment_credit` on the ledger, never a purchase, so it never counts as revenue.
 */
final class AdjustStoreCredits
{
    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    public function handle(User $administrator, Store $store, int $credits, string $why, string $reason, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($administrator, 'admin.store-credits.adjust', $key, [
            'store_id' => $store->id, 'credits' => $credits, 'why' => $why, 'reason' => $reason,
        ], function () use ($administrator, $store, $credits, $why, $reason, $key): Store {
            // Settings, then the ledger: the same lock order as parcel receipt and booking accept, so the
            // adjustment can't deadlock with them. Adding credits needs no balance read.
            $locked = Store::query()->with('owner.user')->findOrFail($store->id);
            StoreSetting::query()->where('store_id', $locked->id)->lockForUpdate()->first();
            if ($locked->application_status !== StoreApplicationStatus::Approved) {
                throw new BusinessRuleException('STORE_CREDITS_NOT_ADJUSTABLE', 'Only an approved store can be given credits.', 409);
            }
            StoreCreditLedgerEntry::create([
                'store_id' => $locked->id,
                'actor_user_id' => $administrator->id,
                'entry_type' => CreditLedgerEntryType::AdjustmentCredit,
                'delta' => $credits,
                'source_key' => "admin-adjustment:{$administrator->id}:{$key}",
                'metadata' => ['why' => $why, 'reason' => $reason],
                'occurred_at' => now(),
            ]);
            $this->activity->audit($administrator, $locked, 'store_credits.adjusted', ['credits' => $credits, 'why' => $why, 'reason' => $reason]);
            $this->activity->notify($locked->owner->user, 'store_credits.adjusted', 'Parcel credits added', "Head office added {$credits} parcel credits to your store. Reason: {$reason}", ['store_id' => $locked->id, 'credits' => $credits]);

            return $locked;
        });

        return Store::query()->forAdmin()->findOrFail($result->id);
    }
}
