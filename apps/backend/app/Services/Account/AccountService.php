<?php

namespace App\Services\Account;

use App\Data\Account\RegisterDeviceData;
use App\Data\Account\UpdateProfileData;
use App\Exceptions\BusinessRuleException;
use App\Exceptions\DeviceOwnershipLockUnavailable;
use App\Models\Device;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;

final class AccountService
{
    public function __construct(
        private readonly DeactivationGuard $guard,
        private readonly AuditRecorder $audit,
        private readonly DeviceOwnershipLock $deviceOwnership,
    ) {}

    public function updateProfile(User $user, UpdateProfileData $data): User
    {
        $user->update(['first_name' => $data->firstName, 'last_name' => $data->lastName, 'mobile_number' => $data->mobileNumber]);

        return $user->fresh(['shopperProfile', 'storeOwnerProfile']);
    }

    public function deactivate(User $user): void
    {
        $connection = DB::connection($user->getConnectionName());

        try {
            $connection->transaction(function () use ($user): void {
                $locked = User::query()->lockForUpdate()->findOrFail($user->id);
                $locked->load(['shopperProfile', 'storeOwnerProfile']);
                $this->guard->ensureAllowed($locked);
                $locked->forceFill(['is_active' => false, 'deactivated_at' => now()])->save();
                $locked->tokens()->delete();
                $locked->devices()->update(['revoked_at' => now()]);
                $this->audit->record($locked, $locked, 'account.deactivated');
            });
        } catch (BusinessRuleException $exception) {
            if ($exception->errorCode === 'ACCOUNT_DEACTIVATION_BLOCKED') {
                $connection->transaction(fn () => $this->audit->record($user, $user, 'account.deactivation.blocked', 'failed', $exception->metadata));
            }

            throw $exception;
        }
    }

    public function registerDevice(User $user, RegisterDeviceData $data): Device
    {
        $hash = hash('sha256', $data->pushToken);

        try {
            return $this->deviceOwnership->run($hash, fn (): Device => DB::transaction(function () use ($user, $data, $hash): Device {
                $device = Device::withTrashed()->where('push_token_hash', $hash)->lockForUpdate()->first();
                $transferred = $device !== null && $device->user_id !== $user->id;
                $previousUserId = $transferred ? $device->user_id : null;

                if ($device === null) {
                    $device = new Device(['push_token_hash' => $hash]);
                } elseif ($transferred) {
                    $this->deleteAccessTokenUnlessShared($device);
                    $device->deliveries()->update(['device_id' => null]);
                }

                $device->forceFill([
                    'user_id' => $user->id,
                    'personal_access_token_id' => $user->currentAccessToken()?->id,
                    'platform' => $data->platform,
                    'push_token' => $data->pushToken,
                    'label' => $data->label,
                    'last_seen_at' => now(),
                    'revoked_at' => null,
                    'deleted_at' => null,
                ])->save();

                $this->audit->record($user, $device, $transferred ? 'device.transferred' : 'device.registered', metadata: array_filter([
                    'platform' => $data->platform,
                    'previous_user_id' => $previousUserId,
                ], fn (mixed $value): bool => $value !== null));

                return $device;
            }));
        } catch (DeviceOwnershipLockUnavailable) {
            throw new BusinessRuleException('DEVICE_REGISTRATION_BUSY', 'Device registration is already in progress.', 409);
        }
    }

    public function deleteDevice(User $user, int $deviceId): void
    {
        DB::transaction(function () use ($user, $deviceId): void {
            $device = $user->devices()->lockForUpdate()->findOrFail($deviceId);
            $token = $device->accessToken()->first();
            $device->update(['revoked_at' => now()]);
            $device->delete();
            if ($token && ! Device::query()
                ->where('personal_access_token_id', $token->id)
                ->whereNull('revoked_at')
                ->exists()) {
                $token->delete();
            }
            $this->audit->record($user, $device, 'device.deleted', metadata: ['platform' => $device->platform]);
        });
    }

    private function deleteAccessTokenUnlessShared(Device $device): void
    {
        $token = $device->accessToken()->first();
        if (! $token) {
            return;
        }

        $shared = Device::query()
            ->where('personal_access_token_id', $token->id)
            ->whereKeyNot($device->id)
            ->whereNull('revoked_at')
            ->exists();

        if (! $shared) {
            $token->delete();
        }
    }
}
