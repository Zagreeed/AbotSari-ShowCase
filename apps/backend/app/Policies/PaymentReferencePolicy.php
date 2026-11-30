<?php

namespace App\Policies;

use App\Models\PaymentReference;
use App\Models\User;

class PaymentReferencePolicy
{
    public function view(User $user, PaymentReference $payment): bool
    {
        return $user->shopperProfile?->id === $payment->booking?->shopper_profile_id
            || $user->storeOwnerProfile?->id === $payment->booking?->store?->store_owner_profile_id
            || $user->storeOwnerProfile?->id === $payment->creditPurchase?->store?->store_owner_profile_id;
    }

    public function review(User $user, PaymentReference $payment): bool
    {
        return $user->storeOwnerProfile?->id === $payment->booking?->store?->store_owner_profile_id;
    }
}
