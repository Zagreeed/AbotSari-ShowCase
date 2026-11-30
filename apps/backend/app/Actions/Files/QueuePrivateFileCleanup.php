<?php

namespace App\Actions\Files;

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Enums\OutboxStatus;
use App\Models\OutboxEvent;
use App\Support\PrivateFileCleanupRecordResult;
use Illuminate\Support\Facades\DB;

final class QueuePrivateFileCleanup
{
    public function __construct(private DispatchNotificationOutbox $outbox) {}

    /** @param array<string, mixed> $metadata */
    public function record(string $disk, string $path, string $aggregateType, ?int $aggregateId, array $metadata = []): OutboxEvent
    {
        return $this->recordWithDisposition($disk, $path, $aggregateType, $aggregateId, $metadata)->event;
    }

    /** @param array<string, mixed> $metadata
     * @param  array<string, mixed>  $context
     */
    public function recordWithDisposition(
        string $disk,
        string $path,
        string $aggregateType,
        ?int $aggregateId,
        array $metadata = [],
        string $cleanupKind = 'generic',
        array $context = [],
        bool $reviveRetryableDeadLetter = false,
    ): PrivateFileCleanupRecordResult {
        return DB::transaction(function () use ($disk, $path, $aggregateType, $aggregateId, $metadata, $cleanupKind, $context, $reviveRetryableDeadLetter): PrivateFileCleanupRecordResult {
            $deduplicationKey = self::deduplicationKey($disk, $path);
            $payload = array_merge([
                'disk' => $disk,
                'path' => $path,
                'cleanup_kind' => $cleanupKind,
                'locator' => ['driver' => $disk, 'path' => $path, 'metadata' => $metadata],
            ], $context);
            $event = OutboxEvent::query()->firstOrCreate(
                ['deduplication_key' => $deduplicationKey],
                [
                    'aggregate_type' => $aggregateType,
                    'aggregate_id' => $aggregateId,
                    'event_type' => 'private_file.delete',
                    'payload' => $payload,
                    'available_at' => now(),
                ],
            );
            if ($event->wasRecentlyCreated) {
                return new PrivateFileCleanupRecordResult($event, 'created');
            }

            $event = OutboxEvent::query()->lockForUpdate()->findOrFail($event->id);
            if ($reviveRetryableDeadLetter
                && $event->status === OutboxStatus::DeadLetter
                && $event->attempts >= 8) {
                $event->update([
                    'aggregate_type' => $aggregateType,
                    'aggregate_id' => $aggregateId,
                    'payload' => $payload,
                    'status' => OutboxStatus::Pending,
                    'attempts' => 0,
                    'available_at' => now(),
                    'processing_started_at' => null,
                    'processed_at' => null,
                    'dead_lettered_at' => null,
                    'last_error' => null,
                ]);

                return new PrivateFileCleanupRecordResult($event->fresh(), 'revived');
            }

            $disposition = in_array($event->status, [OutboxStatus::Pending, OutboxStatus::Failed], true)
                ? 'already_queued'
                : 'skipped';

            return new PrivateFileCleanupRecordResult($event, $disposition);
        });
    }

    public static function deduplicationKey(string $disk, string $path): string
    {
        return 'private-file-delete:'.hash('sha256', $disk."\0".$path);
    }

    public function process(int $eventId): void
    {
        $this->outbox->handle($eventId);
    }
}
