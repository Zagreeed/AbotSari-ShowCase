<?php

namespace App\Services;

use App\Enums\StoreApplicationStatus;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\User;

final class OwnedStoreService
{
    /** @param list<string> $with */
    public function approved(User $user, array $with = []): Store
    {
        abort_unless($user->storeOwnerProfile, 403);

        return Store::query()
            ->where('store_owner_profile_id', $user->storeOwnerProfile->id)
            ->where('application_status', StoreApplicationStatus::Approved)
            ->with($with)
            ->latest('id')
            ->firstOrFail();
    }

    /**
     * @param  list<string>  $bookingWith
     * @param  list<string>  $parcelWith
     * @return array{Booking, Parcel}
     */
    public function bookingParcel(User $user, int $bookingId, int $parcelId, array $bookingWith = [], array $parcelWith = []): array
    {
        abort_unless($user->storeOwnerProfile, 403);
        $booking = Booking::query()
            ->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $user->storeOwnerProfile->id))
            ->with($bookingWith)
            ->findOrFail($bookingId);

        return [$booking, $booking->parcels()->with($parcelWith)->findOrFail($parcelId)];
    }
}
