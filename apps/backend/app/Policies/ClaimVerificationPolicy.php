<?php

namespace App\Policies;

use App\Models\ClaimVerification;
use App\Models\StoreOwnerProfile;
use App\Models\User;

class ClaimVerificationPolicy
{
    public function complete(User $user, ClaimVerification $verification): bool
    {
        return StoreOwnerProfile::query()->where('user_id', $user->id)->whereKey($verification->verified_by_store_owner_profile_id)->exists();
    }
}
