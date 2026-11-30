<?php

namespace App\Contracts;

use App\Models\Device;
use App\Models\Notification;
use App\Support\PushResult;

interface PushGateway
{
    public function send(Device $device, Notification $notification): PushResult;
}
