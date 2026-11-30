<?php

namespace App\Policies;

use App\Enums\StoreApplicationStatus;
use App\Models\Store;
use App\Models\User;

class StorePolicy
{
    public function create(User $user): bool
    {
        return $user->is_active && $user->storeOwnerProfile !== null;
    }

    public function viewApplication(User $user, Store $store): bool
    {
        return $this->owns($user, $store);
    }

    public function updateApplication(User $user, Store $store): bool
    {
        return $this->owns($user, $store) && in_array($store->application_status, [StoreApplicationStatus::Draft, StoreApplicationStatus::Rejected, StoreApplicationStatus::ChangesRequested], true);
    }

    public function submitApplication(User $user, Store $store): bool
    {
        return $this->owns($user, $store) && in_array($store->application_status, [StoreApplicationStatus::Draft, StoreApplicationStatus::Rejected, StoreApplicationStatus::ChangesRequested, StoreApplicationStatus::PendingReview], true);
    }

    public function withdrawApplication(User $user, Store $store): bool
    {
        return $this->owns($user, $store) && in_array($store->application_status, [StoreApplicationStatus::PendingReview, StoreApplicationStatus::Draft], true);
    }

    public function discover(User $user): bool
    {
        return $user->is_active && ($user->shopperProfile !== null || $user->storeOwnerProfile !== null);
    }

    public function manage(User $user, Store $store): bool
    {
        return $this->owns($user, $store) && $store->application_status === StoreApplicationStatus::Approved;
    }

    private function owns(User $user, Store $store): bool
    {
        return $user->is_active && $user->storeOwnerProfile?->id === $store->store_owner_profile_id;
    }
}
