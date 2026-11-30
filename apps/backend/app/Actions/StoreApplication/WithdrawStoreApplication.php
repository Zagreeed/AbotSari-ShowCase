<?php

namespace App\Actions\StoreApplication;

use App\Actions\Support\RunIdempotently;
use App\Enums\StoreApplicationStatus;
use App\Models\Store;
use App\Models\User;

final class WithdrawStoreApplication
{
    use RecordsApplicationEvidence;

    public function __construct(private RunIdempotently $idempotency) {}

    public function handle(Store $store, User $actor, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($actor, 'store-application.withdraw', $key, ['store_id' => $store->id], function () use ($store, $actor): Store {
            $locked = Store::query()->lockForUpdate()->findOrFail($store->id);
            if ($locked->application_status === StoreApplicationStatus::Draft) {
                return $locked;
            }

            $locked->update(['application_status' => StoreApplicationStatus::Draft, 'submitted_at' => null]);
            $this->history($locked, $actor, StoreApplicationStatus::PendingReview->value, StoreApplicationStatus::Draft->value, 'Withdrawn by owner');
            $this->audit($locked, $actor, 'store_application.withdrawn');

            return $locked;
        });

        return $result->load(['documents.file', 'statusHistories']);
    }
}
