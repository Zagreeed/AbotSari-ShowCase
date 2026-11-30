<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\AdministratorProfile;
use App\Models\Store;

final class StoreListingService
{
    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    public function set(AdministratorProfile $administrator, Store $store, StoreListingStatus $status, string $reason, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($administrator->user, "admin.store-listing.{$status->value}", $key, [
            'store_id' => $store->id, 'reason' => $reason,
        ], function () use ($administrator, $store, $status, $reason): Store {
            $locked = Store::query()->with(['owner.user', 'settings'])->lockForUpdate()->findOrFail($store->id);
            if ($status === StoreListingStatus::Active && $locked->application_status !== StoreApplicationStatus::Approved) {
                throw new BusinessRuleException('STORE_LISTING_NOT_ACTIVATABLE', 'Only an approved store can be activated.', 409);
            }
            if ($locked->listing_status === $status) {
                return $locked;
            }
            $from = $locked->listing_status->value;
            $locked->update(['listing_status' => $status]);
            $this->activity->storeStatus($locked, $administrator->user, 'listing', $from, $status->value, $reason);
            $this->activity->audit($administrator->user, $locked, "store_listing.{$status->value}", ['reason' => $reason]);
            $this->activity->notify($locked->owner->user, "store_listing.{$status->value}", 'Store listing updated', "Your store listing is now {$status->value}. Reason: {$reason}", ['store_id' => $locked->id]);

            return $locked;
        });

        return Store::query()->forAdmin()->findOrFail($result->id);
    }
}
