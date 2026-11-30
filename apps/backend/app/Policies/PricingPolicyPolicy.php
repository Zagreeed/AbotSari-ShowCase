<?php

namespace App\Policies;

use App\Models\User;

class PricingPolicyPolicy
{
    /** Store Owners read the ranges their settings are validated against. */
    public function viewCurrent(User $user): bool
    {
        return $user->storeOwnerProfile !== null;
    }
}
