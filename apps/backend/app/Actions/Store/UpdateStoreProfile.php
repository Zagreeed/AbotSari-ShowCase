<?php

namespace App\Actions\Store;

use App\Models\Store;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;

final class UpdateStoreProfile
{
    public function __construct(private readonly AuditRecorder $audit) {}

    /** @param array{name?: string, description?: string|null} $data */
    public function handle(User $actor, Store $store, array $data): Store
    {
        return DB::transaction(function () use ($actor, $store, $data): Store {
            $locked = Store::query()->lockForUpdate()->findOrFail($store->id);
            $before = $locked->only(['name', 'description']);
            $locked->update($data);
            $this->audit->record($actor, $locked, 'store.profile.updated', metadata: ['before' => $before, 'after' => $locked->only(['name', 'description'])]);

            return $locked->fresh();
        });
    }
}
