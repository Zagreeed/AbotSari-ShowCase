<?php

namespace App\Actions\Notification;

use App\Contracts\PrivateFileStore;
use App\Contracts\PushGateway;
use App\Enums\DeliveryStatus;
use App\Enums\OutboxStatus;
use App\Enums\PushOutcome;
use App\Exceptions\DeviceOwnershipLockUnavailable;
use App\Exceptions\PrivateFileOperationException;
use App\Models\Device;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\OperationalHeartbeat;
use App\Models\OutboxEvent;
use App\Models\PrivateFile;
use App\Models\PrivateFileMigrationItem;
use App\Services\Account\DeviceOwnershipLock;
use App\Services\Operations\SanitizeOperationalData;
use App\Support\PushResult;
use Carbon\CarbonInterface;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

final class DispatchNotificationOutbox
{
    private const MAX_ATTEMPTS = 8;

    private readonly Closure $jitter;

    private readonly DeviceOwnershipLock $deviceOwnership;

    public function __construct(
        private PushGateway $gateway,
        private SanitizeOperationalData $sanitizer,
        private PrivateFileStore $privateFiles,
        ?Closure $jitter = null,
        ?DeviceOwnershipLock $deviceOwnership = null,
    ) {
        $this->jitter = $jitter ?? fn (int $maximum): int => random_int(0, $maximum);
        $this->deviceOwnership = $deviceOwnership ?? new DeviceOwnershipLock;
    }

    public function handleDue(int $limit = 100): int
    {
        $this->recoverStaleProcessing();
        OperationalHeartbeat::updateOrCreate(['name' => 'queue'], ['last_seen_at' => now(), 'metadata' => ['worker' => 'outbox']]);
        $ids = OutboxEvent::query()->whereIn('status', [OutboxStatus::Pending->value, OutboxStatus::Failed->value])
            ->where('available_at', '<=', now())->orderBy('id')->limit($limit)->pluck('id');
        foreach ($ids as $id) {
            $this->handle((int) $id);
        }

        return $ids->count();
    }

    public function handle(int $id): void
    {
        $event = DB::transaction(function () use ($id): ?OutboxEvent {
            $locked = OutboxEvent::query()->lockForUpdate()->find($id);
            if (! $locked || ! in_array($locked->status, [OutboxStatus::Pending, OutboxStatus::Failed], true) || $locked->available_at->isFuture()) {
                return null;
            }
            if ($locked->attempts >= $this->maxAttemptsFor($locked)) {
                $this->deadLetter($locked, $locked->last_error);

                return null;
            }
            $locked->update([
                'status' => OutboxStatus::Processing,
                'attempts' => $locked->attempts + 1,
                'processing_started_at' => now(),
            ]);

            return $locked->fresh();
        });
        if (! $event) {
            return;
        }

        try {
            if ($event->event_type === 'private_file.delete') {
                $this->deletePrivateFile($event);

                return;
            }
            $this->sendNotification($event);
        } catch (Throwable $exception) {
            $this->fail($event, $exception->getMessage());
        }
    }

    private function sendNotification(OutboxEvent $event): void
    {
        $notification = Notification::query()->with(['recipient.devices' => fn ($query) => $query->whereNull('revoked_at')])->find($event->payload['notification_id'] ?? null);
        $pending = false;
        $localDeferral = false;
        $providerAttempted = false;
        $terminal = false;
        $reasonCode = null;
        $nextAttemptAt = null;
        if ($notification) {
            foreach ($notification->recipient->devices as $device) {
                $delivery = NotificationDelivery::firstOrCreate(
                    ['notification_id' => $notification->id, 'device_id' => $device->id, 'channel' => 'push'],
                    ['status' => 'pending'],
                );
                if (in_array($delivery->status, [DeliveryStatus::Sent, DeliveryStatus::Suppressed], true)) {
                    continue;
                }
                if ($delivery->status === DeliveryStatus::Failed) {
                    $terminal = true;
                    $reasonCode ??= $delivery->last_error ?? 'terminal_push_failure';

                    continue;
                }
                if ($delivery->next_attempt_at?->isFuture()) {
                    $pending = true;
                    $nextAttemptAt = $this->earlier($nextAttemptAt, $delivery->next_attempt_at);

                    continue;
                }

                if ($this->deliveryRetryExhausted($delivery)) {
                    $delivery->update(['status' => DeliveryStatus::Failed, 'last_error' => 'delivery_retry_exhausted', 'next_attempt_at' => null]);
                    $terminal = true;
                    $reasonCode ??= 'delivery_retry_exhausted';

                    continue;
                }

                try {
                    $this->deviceOwnership->run($device->push_token_hash, function () use (
                        $device,
                        $delivery,
                        $event,
                        $notification,
                        &$localDeferral,
                        &$nextAttemptAt,
                        &$pending,
                        &$providerAttempted,
                        &$reasonCode,
                        &$terminal,
                    ): void {
                        $freshDevice = Device::withTrashed()->find($device->id);
                        if (! $freshDevice || $freshDevice->trashed() || $freshDevice->revoked_at || $freshDevice->user_id !== $notification->recipient_user_id) {
                            return;
                        }
                        try {
                            $result = $this->gateway->send($freshDevice, $notification);
                        } catch (Throwable) {
                            $result = PushResult::retryable('push_gateway_failed');
                        }

                        Log::info('notification.push.result', [
                            'outbox_event_id' => $event->id,
                            'notification_id' => $notification->id,
                            'delivery_id' => $delivery->id,
                            'device_id' => $freshDevice->id,
                            'attempt' => $delivery->attempts + ($result->outcome === PushOutcome::Deferred ? 0 : 1),
                            'outcome' => $result->outcome->value,
                            'reason_code' => $result->reasonCode,
                            'http_status_class' => $result->httpStatusClass,
                            'latency_ms' => $result->latencyMilliseconds,
                        ]);

                        if ($result->outcome === PushOutcome::Deferred) {
                            $localDeferral = true;
                            $pending = true;
                            $reasonCode = $result->reasonCode;
                            $deliveryNextAttemptAt = now()->addSeconds(max(1, $result->retryAfterSeconds ?? 1));
                            $nextAttemptAt = $this->earlier($nextAttemptAt, $deliveryNextAttemptAt);
                            $delivery->update(['status' => DeliveryStatus::Pending, 'last_error' => $reasonCode, 'next_attempt_at' => $deliveryNextAttemptAt]);

                            return;
                        }

                        $providerAttempted = true;
                        $delivery->increment('attempts');
                        match ($result->outcome) {
                            PushOutcome::Sent => $delivery->update(['status' => DeliveryStatus::Sent, 'sent_at' => now(), 'last_error' => null, 'next_attempt_at' => null]),
                            PushOutcome::Suppressed => $delivery->update(['status' => DeliveryStatus::Suppressed, 'sent_at' => null, 'last_error' => null, 'next_attempt_at' => null]),
                            PushOutcome::InvalidDevice => $this->invalidateDevice($delivery, $freshDevice, $result->reasonCode),
                            PushOutcome::Terminal => $terminal = $this->markTerminalDelivery($delivery, $result->reasonCode) || $terminal,
                            PushOutcome::Retryable => $pending = $this->markRetryableDelivery($delivery, $result->reasonCode, $result->retryAfterSeconds, $nextAttemptAt) || $pending,
                            PushOutcome::Deferred => null,
                        };
                        $reasonCode = $result->reasonCode;
                    });
                } catch (DeviceOwnershipLockUnavailable) {
                    $localDeferral = true;
                    $pending = true;
                    $reasonCode = 'device_ownership_busy';
                    $deliveryNextAttemptAt = now()->addSecond();
                    $nextAttemptAt = $this->earlier($nextAttemptAt, $deliveryNextAttemptAt);
                    $delivery->update([
                        'status' => DeliveryStatus::Pending,
                        'last_error' => $reasonCode,
                        'next_attempt_at' => $deliveryNextAttemptAt,
                    ]);
                }
            }
        }

        if ($pending) {
            $this->failAt(
                $event,
                $nextAttemptAt ?? now()->addSeconds($this->backoffSeconds($event->attempts)),
                $reasonCode,
                $localDeferral && ! $providerAttempted,
            );
        } elseif ($terminal) {
            $this->failTerminal($event, $reasonCode ?? 'terminal_push_failure');
        } else {
            $this->complete($event);
        }
    }

    private function deliveryRetryExhausted(NotificationDelivery $delivery): bool
    {
        return $delivery->attempts >= (int) config('services.fcm.max_attempts', 8)
            || $delivery->created_at->lte(now()->subMinutes((int) config('services.fcm.retry_window_minutes', 60)));
    }

    private function invalidateDevice(NotificationDelivery $delivery, Device $device, ?string $reasonCode): void
    {
        $delivery->update(['status' => DeliveryStatus::Failed, 'last_error' => $reasonCode ?? 'invalid_device', 'next_attempt_at' => null]);
        $device->update(['revoked_at' => now()]);
    }

    private function markTerminalDelivery(NotificationDelivery $delivery, ?string $reasonCode): bool
    {
        $delivery->update(['status' => DeliveryStatus::Failed, 'last_error' => $reasonCode ?? 'terminal_push_failure', 'next_attempt_at' => null]);

        return true;
    }

    private function markRetryableDelivery(NotificationDelivery $delivery, ?string $reasonCode, ?int $retryAfterSeconds, mixed &$nextAttemptAt): bool
    {
        $seconds = $this->backoffSeconds($delivery->attempts, $retryAfterSeconds);
        $deliveryNextAttemptAt = now()->addSeconds($seconds);
        $nextAttemptAt = $this->earlier($nextAttemptAt, $deliveryNextAttemptAt);
        $delivery->update(['status' => DeliveryStatus::Pending, 'last_error' => $reasonCode ?? 'retryable_push_failure', 'next_attempt_at' => $deliveryNextAttemptAt]);

        return true;
    }

    private function failAt(OutboxEvent $event, CarbonInterface $availableAt, ?string $reasonCode, bool $withoutAttempt = false): void
    {
        $this->transitionProcessingLease($event, [
            'status' => OutboxStatus::Failed,
            'attempts' => $withoutAttempt ? max(0, $event->attempts - 1) : $event->attempts,
            'available_at' => $availableAt,
            'processing_started_at' => null,
            'last_error' => $reasonCode ?? 'retryable_push_failure',
        ]);
    }

    private function deletePrivateFile(OutboxEvent $event): void
    {
        if (! $this->authorizePrivateFileCleanup($event)) {
            return;
        }
        $locator = $event->payload['locator'] ?? [
            'driver' => $event->payload['disk'] ?? '',
            'path' => $event->payload['path'] ?? '',
            'metadata' => [],
        ];
        try {
            $deleted = $this->privateFiles->delete(
                (string) ($locator['driver'] ?? ''),
                (string) ($locator['path'] ?? ''),
                is_array($locator['metadata'] ?? null) ? $locator['metadata'] : [],
            );
        } catch (Throwable $exception) {
            if ($exception instanceof PrivateFileOperationException && ! $exception->retryable) {
                $this->failTerminal($event, $exception->reasonCode);
            } elseif ($exception instanceof PrivateFileOperationException) {
                $this->failPrivateFileRetryable($event, $exception->reasonCode);
            } else {
                $this->fail($event, 'private_file_delete_failed');
            }

            return;
        }

        $deleted ? $this->complete($event) : $this->fail($event, 'Private file deletion failed.');
    }

    private function authorizePrivateFileCleanup(OutboxEvent $event): bool
    {
        if (($event->payload['cleanup_kind'] ?? null) !== 'retained_source') {
            return true;
        }

        return DB::transaction(function () use ($event): bool {
            $item = PrivateFileMigrationItem::query()->lockForUpdate()->find($event->aggregate_id);
            $file = $item?->private_file_id === null
                ? null
                : PrivateFile::query()->lockForUpdate()->find($item->private_file_id);
            $lockedEvent = OutboxEvent::query()->lockForUpdate()->find($event->id);
            if (! $lockedEvent
                || $lockedEvent->status !== OutboxStatus::Processing
                || ! $lockedEvent->processing_started_at?->equalTo($event->processing_started_at)) {
                return false;
            }

            $source = $item?->source_locator;
            $target = $item?->target_locator;
            $locator = $lockedEvent->payload['locator'] ?? [];
            $authorized = $item?->status === 'cut_over'
                && is_array($source)
                && is_array($target)
                && $file !== null
                && ($locator['driver'] ?? null) === ($source['driver'] ?? null)
                && ($locator['path'] ?? null) === ($source['path'] ?? null)
                && $file->disk === ($target['driver'] ?? null)
                && $file->path === ($target['path'] ?? null);
            if ($authorized) {
                return true;
            }

            $lockedEvent->update([
                'status' => OutboxStatus::Cancelled,
                'processing_started_at' => null,
                'last_error' => 'retained_source_cleanup_not_authorized',
            ]);

            return false;
        });
    }

    private function recoverStaleProcessing(): void
    {
        $expiredBefore = now()->subMinutes(5);

        OutboxEvent::query()->where('status', OutboxStatus::Processing->value)
            ->where('processing_started_at', '<=', $expiredBefore)
            ->orderBy('id')->limit(100)->get()->each(function (OutboxEvent $event) use ($expiredBefore): void {
                if ($event->attempts >= $this->maxAttemptsFor($event)) {
                    $attributes = [
                        'status' => OutboxStatus::DeadLetter,
                        'dead_lettered_at' => now(),
                        'processing_started_at' => null,
                        'last_error' => $this->sanitizer->text('Stale processing lease exhausted all attempts.'),
                    ];
                } else {
                    $attributes = [
                        'status' => OutboxStatus::Failed,
                        'available_at' => now(),
                        'processing_started_at' => null,
                        'last_error' => $this->sanitizer->text('Stale processing lease recovered.'),
                    ];
                }

                $this->transitionProcessingLease($event, $attributes, $expiredBefore);
            });
    }

    private function fail(OutboxEvent $event, ?string $error): void
    {
        if ($event->attempts >= self::MAX_ATTEMPTS) {
            $this->transitionProcessingLease($event, [
                'status' => OutboxStatus::DeadLetter,
                'dead_lettered_at' => now(),
                'processing_started_at' => null,
                'last_error' => $this->sanitizer->text($error),
            ]);

            return;
        }
        $this->transitionProcessingLease($event, [
            'status' => OutboxStatus::Failed,
            'available_at' => now()->addSeconds($this->backoffSeconds($event->attempts)),
            'processing_started_at' => null,
            'last_error' => $this->sanitizer->text($error),
        ]);
    }

    private function failTerminal(OutboxEvent $event, string $reasonCode): void
    {
        $this->transitionProcessingLease($event, [
            'status' => OutboxStatus::DeadLetter,
            'dead_lettered_at' => now(),
            'processing_started_at' => null,
            'last_error' => $reasonCode,
        ]);
    }

    private function failPrivateFileRetryable(OutboxEvent $event, string $reasonCode): void
    {
        if ($event->attempts >= self::MAX_ATTEMPTS) {
            $this->transitionProcessingLease($event, [
                'status' => OutboxStatus::DeadLetter,
                'dead_lettered_at' => now(),
                'processing_started_at' => null,
                'last_error' => $reasonCode,
            ]);

            return;
        }
        $this->transitionProcessingLease($event, [
            'status' => OutboxStatus::Failed,
            'available_at' => now()->addSeconds($this->backoffSeconds($event->attempts)),
            'processing_started_at' => null,
            'last_error' => $reasonCode,
        ]);
    }

    private function complete(OutboxEvent $event): void
    {
        $this->transitionProcessingLease($event, [
            'status' => OutboxStatus::Processed,
            'processed_at' => now(),
            'processing_started_at' => null,
            'last_error' => null,
        ]);
    }

    private function transitionProcessingLease(OutboxEvent $event, array $attributes, ?CarbonInterface $expiredBefore = null): bool
    {
        if (! $event->processing_started_at) {
            return false;
        }

        $query = OutboxEvent::query()
            ->whereKey($event->id)
            ->where('status', OutboxStatus::Processing->value)
            ->where('processing_started_at', $event->processing_started_at);

        if ($expiredBefore) {
            $query->where('processing_started_at', '<=', $expiredBefore);
        }

        return $query->update($attributes) === 1;
    }

    private function deadLetter(OutboxEvent $event, ?string $error): void
    {
        $event->update([
            'status' => OutboxStatus::DeadLetter,
            'dead_lettered_at' => now(),
            'processing_started_at' => null,
            'last_error' => $this->sanitizer->text($error),
        ]);
    }

    private function backoffSeconds(int $attempt, ?int $minimum = null): int
    {
        $maximum = (int) config('services.fcm.retry_max_seconds', 3600);
        $base = min($maximum, 30 * (2 ** min(max(0, $attempt - 1), 7)));
        $withJitter = min($maximum, $base + ($this->jitter)(max(1, intdiv($base, 4))));

        return min($maximum, max($minimum ?? 0, $withJitter));
    }

    private function maxAttemptsFor(OutboxEvent $event): int
    {
        return $event->event_type === 'notification.push'
            ? PHP_INT_MAX
            : self::MAX_ATTEMPTS;
    }

    private function earlier(mixed $current, CarbonInterface $candidate): CarbonInterface
    {
        return $current instanceof CarbonInterface && $current->lte($candidate) ? $current : $candidate;
    }
}
