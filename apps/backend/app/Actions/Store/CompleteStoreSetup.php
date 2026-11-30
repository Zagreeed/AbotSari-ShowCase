<?php

namespace App\Actions\Store;

use App\Exceptions\BusinessRuleException;
use App\Models\Store;
use App\Models\StoreSetting;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;

/** "Open my store": the owner's word that setup is done, which is what puts the store on the shopper map. */
final class CompleteStoreSetup
{
    public function __construct(private readonly AuditRecorder $audit) {}

    public function handle(User $actor, Store $store): Store
    {
        return DB::transaction(function () use ($actor, $store): Store {
            $locked = Store::query()->whereKey($store->id)->lockForUpdate()->firstOrFail();
            // A settings save rewrites the hours under this lock, so the open-day check below
            // never reads hours that a save in flight is about to replace.
            StoreSetting::query()->where('store_id', $store->id)->lockForUpdate()->firstOrFail();
            if ($locked->setup_completed_at === null) {
                if (! $locked->operatingHours()->where('is_closed', false)->exists()) {
                    throw new BusinessRuleException('STORE_HOURS_REQUIRED', 'Save at least one open pickup day before opening your store.');
                }
                $locked->update(['setup_completed_at' => now()]);
                $this->audit->record($actor, $locked, 'store.setup.completed');
            }

            return $locked->fresh(['settings', 'operatingHours', 'paymentMethods']);
        });
    }
}
