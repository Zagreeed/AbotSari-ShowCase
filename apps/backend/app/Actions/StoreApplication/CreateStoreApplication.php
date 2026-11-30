<?php

namespace App\Actions\StoreApplication;

use App\Actions\Support\RunIdempotently;
use App\Enums\PaymentMethod;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\StoreOwnerProfile;

final class CreateStoreApplication
{
    use RecordsApplicationEvidence;

    public function __construct(private RunIdempotently $idempotency) {}

    public function handle(StoreOwnerProfile $owner, array $data, string $key): Store
    {
        /** @var Store $store */
        $store = $this->idempotency->model($owner->user, 'store-application.create', $key, $data, function () use ($owner, $data): Store {
            $lockedOwner = StoreOwnerProfile::query()->lockForUpdate()->findOrFail($owner->id);
            if ($lockedOwner->stores()->exists()) {
                throw new BusinessRuleException('STORE_APPLICATION_EXISTS', 'A current store application already exists.', 409);
            }

            $store = $lockedOwner->stores()->create($data + [
                'application_status' => StoreApplicationStatus::Draft,
                'listing_status' => StoreListingStatus::Inactive,
            ]);
            $store->settings()->create(PricingPolicy::current()->newStoreSettings());
            $store->paymentMethods()->create(['method' => PaymentMethod::Cash, 'is_enabled' => true]);
            $this->history($store, $owner->user, null, StoreApplicationStatus::Draft->value);
            $this->audit($store, $owner->user, 'store_application.created');

            return $store;
        });

        return $store->load(['documents.file', 'statusHistories']);
    }
}
