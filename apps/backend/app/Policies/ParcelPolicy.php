<?php

namespace App\Policies;

use App\Models\Parcel;
use App\Models\StoreOwnerProfile;
use App\Models\User;

class ParcelPolicy
{
    public function view(User $user, Parcel $parcel): bool
    {
        return $user->shopperProfile?->id === $parcel->booking->shopper_profile_id;
    }

    public function receive(User $user, Parcel $parcel): bool
    {
        return StoreOwnerProfile::query()->where('user_id', $user->id)->whereKey($parcel->booking->store->store_owner_profile_id)->exists();
    }

    /** The store that holds the booking may report a delivery problem on its parcels. */
    public function reportIssue(User $user, Parcel $parcel): bool
    {
        return $this->receive($user, $parcel);
    }
}
