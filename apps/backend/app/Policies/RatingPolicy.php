<?php

namespace App\Policies;

use App\Models\Rating;
use App\Models\User;

class RatingPolicy
{
    public function update(User $user, Rating $rating): bool
    {
        return $user->shopperProfile?->id === $rating->shopper_profile_id;
    }
}
