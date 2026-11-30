<?php

namespace App\Actions\Store;

use App\Actions\Support\RunIdempotently;
use App\Models\Store;
use App\Models\User;
use App\Services\Admin\AdminActivityRecorder;

/** Head office corrects a store's name or address. The map pin, and so `region_code`, never moves here. */
final class EditStoreProfileAsAdmin
{
    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    /** @param array{name: string, address: string, barangay: string, city: string} $fields */
    public function handle(User $administrator, Store $store, array $fields, string $reason, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($administrator, 'admin.store.edit', $key, [
            'store_id' => $store->id, ...$fields, 'reason' => $reason,
        ], function () use ($administrator, $store, $fields, $reason): Store {
            $locked = Store::query()->with('owner.user')->lockForUpdate()->findOrFail($store->id);
            $before = $locked->only(array_keys($fields));
            $locked->fill($fields);
            $changed = array_keys($locked->getDirty());
            if ($changed === []) {
                return $locked;
            }
            $locked->save();
            $this->activity->audit($administrator, $locked, 'store.profile_updated', [
                'fields' => $changed,
                'before' => array_intersect_key($before, array_flip($changed)),
                'after' => $locked->only($changed),
                'reason' => $reason,
            ]);
            $this->activity->notify($locked->owner->user, 'store.profile_updated', 'Store profile updated', "Head office updated your store's details. Reason: {$reason}", ['store_id' => $locked->id]);

            return $locked;
        });

        return Store::query()->forAdmin()->findOrFail($result->id);
    }
}
