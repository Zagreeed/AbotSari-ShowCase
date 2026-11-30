<?php

namespace App\Services\Files;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Contracts\PrivateFileStore;
use App\Enums\OutboxStatus;
use App\Exceptions\PrivateFileOperationException;
use App\Models\OutboxEvent;
use App\Models\PrivateFile;
use App\Models\PrivateFileMigrationItem;
use App\Models\PrivateFileMigrationRun;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

final class PrivateFileCloudinaryMigration
{
    public const TOTAL_KEYS = [
        'scanned', 'eligible', 'already_cloudinary', 'soft_deleted', 'missing_source', 'checksum_missing',
        'checksum_mismatched', 'copied', 'verified', 'skipped', 'failed', 'cut_over', 'rolled_back',
        'local_source_retained',
    ];

    public function __construct(
        private PrivateFileStore $files,
        private QueuePrivateFileCleanup $cleanup,
    ) {}

    /** @param list<int> $fileIds
     * @return array<string, int>
     */
    public function plan(array $fileIds = [], ?int $limit = null): array
    {
        return $this->inventory(null, $fileIds, $limit);
    }

    /** @param list<int> $fileIds */
    public function createRun(array $fileIds = [], ?int $limit = null): PrivateFileMigrationRun
    {
        return DB::transaction(function () use ($fileIds, $limit): PrivateFileMigrationRun {
            $run = PrivateFileMigrationRun::query()->create([
                'source_driver' => 'local',
                'target_driver' => 'cloudinary',
                'status' => 'staging',
                'selection' => ['file_ids' => $fileIds, 'limit' => $limit],
                'totals' => $this->emptyTotals(),
            ]);
            $run->update(['totals' => $this->inventory($run, $fileIds, $limit)]);

            return $run->fresh();
        });
    }

    public function stage(PrivateFileMigrationRun $run, int $batch): PrivateFileMigrationRun
    {
        $run->items()->whereIn('status', ['planned', 'failed'])->orderBy('id')->chunkById($batch, function ($items): void {
            foreach ($items as $item) {
                $this->stageItem($item);
            }
        });
        $totals = $this->totals($run->fresh());
        $failed = $run->items()->whereIn('status', ['failed', 'missing_source', 'checksum_mismatched'])->exists();
        $pending = $run->items()->whereNotIn('status', ['verified', 'cut_over', 'rolled_back', 'failed', 'missing_source'])->exists();
        $run->update([
            'status' => $failed || $pending ? 'staging_failed' : 'verified',
            'staged_at' => now(),
            'totals' => $totals,
        ]);

        return $run->fresh();
    }

    public function cutover(PrivateFileMigrationRun $run, int $batch): PrivateFileMigrationRun
    {
        if ($run->items()->whereNotIn('status', ['verified', 'cut_over', 'cutover_failed'])->exists()) {
            throw new PrivateFileOperationException('migration_not_fully_verified', false);
        }
        $run->items()->whereIn('status', ['verified', 'cutover_failed'])->orderBy('id')->chunkById($batch, function ($items): void {
            foreach ($items as $item) {
                try {
                    DB::transaction(function () use ($item): void {
                        $lockedItem = PrivateFileMigrationItem::query()->lockForUpdate()->findOrFail($item->id);
                        if (! in_array($lockedItem->status, ['verified', 'cutover_failed'], true)) {
                            return;
                        }
                        $file = PrivateFile::query()->lockForUpdate()->find($lockedItem->private_file_id);
                        $source = $lockedItem->source_locator;
                        $target = $lockedItem->target_locator;
                        if (! $file || $file->disk !== ($source['driver'] ?? null) || $file->path !== ($source['path'] ?? null) || ! is_array($target)) {
                            throw new PrivateFileOperationException('migration_source_changed', false);
                        }
                        $attributes = [
                            'disk' => $target['driver'],
                            'path' => $target['path'],
                            'metadata' => $target['metadata'],
                        ];
                        if ($file->checksum_sha256 === null) {
                            $attributes['checksum_sha256'] = $lockedItem->expected_checksum;
                        }
                        $file->update($attributes);
                        $lockedItem->update(['status' => 'cut_over', 'cutover_at' => now(), 'error_code' => null]);
                    });
                } catch (Throwable $exception) {
                    $code = $exception instanceof PrivateFileOperationException ? $exception->reasonCode : 'migration_cutover_failed';
                    PrivateFileMigrationItem::query()->whereKey($item->id)
                        ->whereIn('status', ['verified', 'cutover_failed'])
                        ->update(['status' => 'cutover_failed', 'error_code' => $code]);
                }
            }
        });
        $failed = $run->items()->where('status', 'cutover_failed')->exists();
        $run->update([
            'status' => $failed ? 'cutover_failed' : 'cut_over',
            'cutover_completed_at' => $failed ? null : now(),
            'totals' => $this->totals($run->fresh()),
        ]);

        return $run->fresh();
    }

    public function rollback(PrivateFileMigrationRun $run, int $batch): PrivateFileMigrationRun
    {
        $run->items()->where('status', 'cut_over')->orderBy('id')->chunkById($batch, function ($items): void {
            foreach ($items as $item) {
                DB::transaction(function () use ($item): void {
                    $lockedItem = PrivateFileMigrationItem::query()->lockForUpdate()->findOrFail($item->id);
                    if ($lockedItem->status !== 'cut_over') {
                        return;
                    }
                    $file = PrivateFile::query()->lockForUpdate()->find($lockedItem->private_file_id);
                    $source = $lockedItem->source_locator;
                    $target = $lockedItem->target_locator;
                    if (! $file || ! is_array($target) || $file->disk !== ($target['driver'] ?? null) || $file->path !== ($target['path'] ?? null)) {
                        throw new PrivateFileOperationException('migration_target_changed', false);
                    }
                    $cleanupEvent = OutboxEvent::query()
                        ->where('deduplication_key', QueuePrivateFileCleanup::deduplicationKey((string) ($source['driver'] ?? ''), (string) ($source['path'] ?? '')))
                        ->lockForUpdate()
                        ->first();
                    if ($cleanupEvent && ($cleanupEvent->payload['cleanup_kind'] ?? null) === 'retained_source') {
                        $cancelable = in_array($cleanupEvent->status, [OutboxStatus::Pending, OutboxStatus::Failed, OutboxStatus::Cancelled], true)
                            || ($cleanupEvent->status === OutboxStatus::DeadLetter && $cleanupEvent->attempts >= 8);
                        if (! $cancelable) {
                            throw new PrivateFileOperationException('migration_source_cleanup_irreversible', false);
                        }
                        if ($cleanupEvent->status !== OutboxStatus::Cancelled) {
                            $cleanupEvent->update([
                                'status' => OutboxStatus::Cancelled,
                                'processing_started_at' => null,
                                'last_error' => 'cancelled_by_migration_rollback',
                            ]);
                        }
                    }
                    $file->update([
                        'disk' => $source['driver'],
                        'path' => $source['path'],
                        'metadata' => $lockedItem->source_metadata,
                        'checksum_sha256' => $source['stored_checksum'] ?? null,
                    ]);
                    $lockedItem->update(['status' => 'rolled_back', 'rollback_at' => now(), 'error_code' => null]);
                });
            }
        });
        $run->update(['status' => 'rolled_back', 'rollback_completed_at' => now(), 'totals' => $this->totals($run->fresh())]);

        return $run->fresh();
    }

    /** @return array<string, int> */
    public function totals(PrivateFileMigrationRun $run): array
    {
        $totals = array_replace($this->emptyTotals(), $run->totals ?? []);
        $totals['copied'] = $run->items()->whereNotNull('target_locator')->count();
        $totals['verified'] = $run->items()->whereIn('status', ['verified', 'cutover_failed', 'cut_over', 'rolled_back'])->count();
        $totals['failed'] = $run->items()->whereIn('status', ['failed', 'checksum_mismatched', 'cutover_failed'])->count();
        $totals['missing_source'] = $run->items()->where('status', 'missing_source')->count();
        $totals['cut_over'] = $run->items()->whereIn('status', ['cut_over', 'rolled_back'])->count();
        $totals['rolled_back'] = $run->items()->where('status', 'rolled_back')->count();
        $totals['local_source_retained'] = $totals['copied'];
        $totals['skipped'] = $totals['already_cloudinary'] + $totals['soft_deleted'];

        return $totals;
    }

    /** @param list<int> $fileIds
     * @return array<string, int>
     */
    private function inventory(?PrivateFileMigrationRun $run, array $fileIds, ?int $limit): array
    {
        $totals = $this->emptyTotals();
        $query = PrivateFile::withTrashed()->orderBy('id');
        $this->selection($query, $fileIds, $limit);
        foreach ($query->cursor() as $file) {
            $totals['scanned']++;
            if ($file->trashed()) {
                $totals['soft_deleted']++;

                continue;
            }
            if ($file->disk === 'cloudinary') {
                $totals['already_cloudinary']++;

                continue;
            }
            if ($file->disk !== 'local') {
                $totals['failed']++;

                continue;
            }
            if (! Storage::disk('local')->exists($file->path)) {
                $totals['missing_source']++;
                $this->recordItem($run, $file, 'missing_source');

                continue;
            }
            $stream = Storage::disk('local')->readStream($file->path);
            if (! is_resource($stream)) {
                $totals['missing_source']++;
                $this->recordItem($run, $file, 'missing_source');

                continue;
            }
            try {
                $hash = hash_init('sha256');
                $size = 0;
                while (! feof($stream)) {
                    $chunk = fread($stream, 8192);
                    if ($chunk === false) {
                        throw new PrivateFileOperationException('migration_source_read_failed', false);
                    }
                    hash_update($hash, $chunk);
                    $size += strlen($chunk);
                }
                $checksum = hash_final($hash);
            } finally {
                fclose($stream);
            }
            if ($file->checksum_sha256 === null) {
                $totals['checksum_missing']++;
            } elseif (! hash_equals($file->checksum_sha256, $checksum)) {
                $totals['checksum_mismatched']++;
                $totals['failed']++;
                $this->recordItem($run, $file, 'checksum_mismatched', $size, $checksum, 'source_checksum_mismatch');

                continue;
            }
            $totals['eligible']++;
            $this->recordItem($run, $file, 'planned', $size, $checksum);
        }
        $totals['skipped'] = $totals['already_cloudinary'] + $totals['soft_deleted'];

        return $totals;
    }

    private function stageItem(PrivateFileMigrationItem $item): void
    {
        $claimed = PrivateFileMigrationItem::query()
            ->whereKey($item->id)
            ->whereIn('status', ['planned', 'failed'])
            ->update([
                'status' => 'staging',
                'attempts' => DB::raw('attempts + 1'),
                'error_code' => null,
            ]);
        if ($claimed !== 1) {
            return;
        }
        $item->refresh();
        try {
            $source = $item->source_locator;
            $bytes = Storage::disk('local')->get($source['path']);
            if (! is_string($bytes)) {
                throw new PrivateFileOperationException('migration_source_missing', false);
            }
            if (strlen($bytes) !== $item->expected_size || hash('sha256', $bytes) !== $item->expected_checksum) {
                throw new PrivateFileOperationException('migration_source_changed', false);
            }
            $target = $item->target_locator;
            if (! is_array($target)) {
                $classification = str_starts_with((string) ($source['mime_type'] ?? ''), 'image/') ? 'image' : 'raw';
                $extension = strtolower(pathinfo((string) ($source['original_name'] ?? ''), PATHINFO_EXTENSION)) ?: ($classification === 'image' ? 'jpg' : 'bin');
                $previous = config('private-files.driver');
                config()->set('private-files.driver', 'cloudinary');
                try {
                    $stored = $this->files->store($bytes, 'migrations/'.$item->run_id, $extension, $classification, $item->source_metadata ?? []);
                } finally {
                    config()->set('private-files.driver', $previous);
                }
                $target = ['driver' => $stored->driver, 'path' => $stored->path, 'metadata' => $stored->metadata];
                $persisted = PrivateFileMigrationItem::query()->whereKey($item->id)->where('status', 'staging')->update([
                    'target_locator' => json_encode($target, JSON_THROW_ON_ERROR),
                    'target_metadata' => json_encode($stored->metadata, JSON_THROW_ON_ERROR),
                ]);
                if ($persisted !== 1) {
                    $this->discardTarget($item->id, $target, false);

                    return;
                }
                $item->refresh();
            }
            $stream = $this->files->readStream('cloudinary', $target['path'], $target['metadata']);
            if (! is_resource($stream)) {
                throw new PrivateFileOperationException('migration_verification_read_failed', true);
            }
            try {
                $observed = stream_get_contents($stream);
            } finally {
                fclose($stream);
            }
            if (! is_string($observed)) {
                throw new PrivateFileOperationException('migration_verification_read_failed', true);
            }
            $observedChecksum = hash('sha256', $observed);
            $expectedResource = str_starts_with((string) ($source['mime_type'] ?? ''), 'image/') ? 'image' : 'raw';
            $folder = trim((string) config('private-files.cloudinary.folder'), '/');
            if (strlen($observed) !== $item->expected_size
                || $observedChecksum !== $item->expected_checksum
                || ($target['metadata']['resource_type'] ?? null) !== $expectedResource
                || ($target['metadata']['delivery_type'] ?? null) !== 'authenticated'
                || ! str_starts_with($target['path'], $folder.'/')
                || ! is_string($target['metadata']['asset_id'] ?? null)) {
                throw new PrivateFileOperationException('migration_verification_mismatch', false);
            }
            PrivateFileMigrationItem::query()->whereKey($item->id)->where('status', 'staging')->update([
                'status' => 'verified',
                'observed_size' => strlen($observed),
                'observed_checksum' => $observedChecksum,
                'verified_at' => now(),
                'error_code' => null,
            ]);
        } catch (Throwable $exception) {
            $code = $exception instanceof PrivateFileOperationException ? $exception->reasonCode : 'migration_provider_unavailable';
            PrivateFileMigrationItem::query()->whereKey($item->id)->where('status', 'staging')->update(['status' => 'failed', 'error_code' => $code]);
            $item->refresh();
            if (is_array($item->target_locator) && $code === 'migration_verification_mismatch') {
                $this->discardTarget($item->id, $item->target_locator);
            }
        }
    }

    /** @param array<string, mixed> $target */
    private function discardTarget(int $itemId, array $target, bool $clearLedger = true): void
    {
        try {
            $deleted = $this->files->delete('cloudinary', (string) $target['path'], $target['metadata'] ?? []);
        } catch (Throwable) {
            $deleted = false;
        }

        if ($deleted && $clearLedger) {
            PrivateFileMigrationItem::query()->whereKey($itemId)->update([
                'target_locator' => null,
                'target_metadata' => null,
            ]);

            return;
        }
        if ($deleted) {
            return;
        }

        DB::transaction(function () use ($itemId, $target, $clearLedger): void {
            $item = PrivateFileMigrationItem::query()->lockForUpdate()->findOrFail($itemId);
            $cleanup = $this->cleanup->recordWithDisposition(
                'cloudinary',
                (string) $target['path'],
                PrivateFileMigrationItem::class,
                $item->id,
                $target['metadata'] ?? [],
                cleanupKind: 'mismatched_target',
            );
            $cleanupOwnsTarget = $cleanup->disposition !== 'skipped'
                || in_array($cleanup->event->status, [OutboxStatus::Processing, OutboxStatus::Processed], true);
            if ($clearLedger && $cleanupOwnsTarget) {
                $item->update(['target_locator' => null, 'target_metadata' => null]);
            }
        });
    }

    private function recordItem(?PrivateFileMigrationRun $run, PrivateFile $file, string $status, ?int $size = null, ?string $checksum = null, ?string $error = null): void
    {
        if (! $run) {
            return;
        }
        $run->items()->create([
            'private_file_id' => $file->id,
            'source_locator' => [
                'driver' => $file->disk,
                'path' => $file->path,
                'mime_type' => $file->mime_type,
                'original_name' => $file->original_name,
                'stored_checksum' => $file->checksum_sha256,
            ],
            'source_metadata' => $file->metadata ?? [],
            'expected_size' => $size ?? $file->size_bytes,
            'expected_checksum' => $checksum ?? $file->checksum_sha256,
            'status' => $status,
            'error_code' => $error,
        ]);
    }

    private function selection(Builder $query, array $fileIds, ?int $limit): void
    {
        if ($fileIds !== []) {
            $query->whereKey($fileIds);
        }
        if ($limit !== null) {
            $query->limit($limit);
        }
    }

    /** @return array<string, int> */
    private function emptyTotals(): array
    {
        return array_fill_keys(self::TOTAL_KEYS, 0);
    }
}
