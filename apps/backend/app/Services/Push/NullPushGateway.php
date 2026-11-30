<?php

namespace App\Services\Push;

use App\Contracts\PushGateway;
use App\Models\Device;
use App\Models\Notification;
use App\Support\PushResult;

class NullPushGateway implements PushGateway
{
    public function send(Device $device, Notification $notification): PushResult
    {
        return PushResult::suppressed();
    }
}
