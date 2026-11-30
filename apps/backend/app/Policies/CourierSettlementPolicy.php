<?php

namespace App\Policies;

use App\Models\CourierSettlement;
use App\Models\User;
use Illuminate\Auth\Access\Response;

final class CourierSettlementPolicy
{
    public function viewEvidence(User $user, CourierSettlement $settlement): Response
    {
        $booking = $settlement->parcel->booking;
        $isParticipant = $user->administratorProfile !== null
            || $user->shopperProfile?->id === $booking->shopper_profile_id
            || $user->storeOwnerProfile?->id === $booking->store->store_owner_profile_id;

        return $isParticipant
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
