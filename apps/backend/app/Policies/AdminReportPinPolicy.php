<?php

namespace App\Policies;

use App\Models\AdminReportPin;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Pins are personal: another administrator's pin doesn't exist as far as you can tell. */
class AdminReportPinPolicy
{
    public function delete(User $user, AdminReportPin $pin): Response
    {
        return (int) $pin->user_id === (int) $user->id ? Response::allow() : Response::denyAsNotFound();
    }
}
