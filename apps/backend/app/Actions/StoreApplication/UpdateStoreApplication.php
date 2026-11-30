<?php

namespace App\Actions\StoreApplication;

use App\Models\Store;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class UpdateStoreApplication
{
    use RecordsApplicationEvidence;

    public function handle(Store $store, User $actor, array $data): Store
    {
        return DB::transaction(function () use ($store, $actor, $data): Store {
            $locked = Store::query()->lockForUpdate()->findOrFail($store->id);
            $locked->update($data);
            $this->audit($locked, $actor, 'store_application.updated', ['fields' => array_keys($data)]);

            return $locked->load(['documents.file', 'statusHistories']);
        });
    }
}
