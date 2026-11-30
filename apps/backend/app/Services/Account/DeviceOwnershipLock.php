<?php

namespace App\Services\Account;

use App\Exceptions\DeviceOwnershipLockUnavailable;
use Closure;
use Illuminate\Support\Facades\Cache;

final class DeviceOwnershipLock
{
    public function run(string $pushTokenHash, Closure $callback): mixed
    {
        $lock = Cache::lock($this->key($pushTokenHash), $this->leaseSeconds());

        if (! $lock->get()) {
            throw new DeviceOwnershipLockUnavailable;
        }

        try {
            return $callback();
        } finally {
            $lock->release();
        }
    }

    public function key(string $pushTokenHash): string
    {
        return 'device-ownership:'.$pushTokenHash;
    }

    public function leaseSeconds(): int
    {
        return max(30, (2 * (int) config('services.fcm.request_timeout', 10)) + 15);
    }
}
