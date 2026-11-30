<?php

namespace App\Policies;

use App\Models\Booking;
use App\Models\StoreOwnerProfile;
use App\Models\User;

class BookingPolicy
{
    public function view(User $user, Booking $booking): bool
    {
        return $user->shopperProfile?->id === $booking->shopper_profile_id
            || StoreOwnerProfile::query()->where('user_id', $user->id)->whereKey($booking->store?->store_owner_profile_id)->exists();
    }

    public function updateAsShopper(User $user, Booking $booking): bool
    {
        return $user->shopperProfile?->id === $booking->shopper_profile_id;
    }

    public function fulfil(User $user, Booking $booking): bool
    {
        return StoreOwnerProfile::query()->where('user_id', $user->id)->whereKey($booking->store?->store_owner_profile_id)->exists();
    }
}
