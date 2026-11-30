<?php

namespace App\Console\Commands;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Models\AuditLog;
use App\Models\PrivateFile;
use App\Models\PrivateFileMigrationItem;
use App\Models\PrivateFileMigrationRun;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class CleanupRetainedPrivateFilesCommand extends Command
{
    protected $signature = 'private-files:retention-cleanup
        {--run= : Cut-over migration run UUID}
        {--retention-window-closed : Confirm the approved retention window is closed}
        {--approver= : Named approver for the audited cleanup}
        {--execute : Queue idempotent local-source deletion}';

    protected $description = 'Dry-run or queue audited cleanup of retained local private-file originals.';

    public function handle(QueuePrivateFileCleanup $cleanup): int
    {
        $runId = (string) $this->option('run');
        $run = PrivateFileMigrationRun::query()->find($runId);
        if (! $run || $run->status !== 'cut_over') {
            return $this->reject('cutover_run_required');
        }
        $items = $run->items()->where('status', 'cut_over');
        $eligible = (clone $items)->count();
        if (! $this->option('execute')) {
            $this->line(json_encode(['writes' => false, 'run_id' => $run->id, 'eligible' => $eligible], JSON_THROW_ON_ERROR));

            return self::SUCCESS;
        }
        $approver = trim((string) $this->option('approver'));
        if (! $this->option('retention-window-closed')) {
            return $this->reject('retention_window_open');
        }
        if ($approver === '') {
            return $this->reject('named_approver_required');
        }
        $counts = ['created' => 0, 'revived' => 0, 'already_queued' => 0, 'skipped' => 0];
        (clone $items)->orderBy('id')->chunkById(100, function ($items) use ($cleanup, $run, $approver, &$counts): void {
            foreach ($items as $item) {
                $disposition = DB::transaction(function () use ($cleanup, $item, $run, $approver): string {
                    $lockedItem = PrivateFileMigrationItem::query()->lockForUpdate()->findOrFail($item->id);
                    $file = $lockedItem->private_file_id === null
                        ? null
                        : PrivateFile::query()->lockForUpdate()->find($lockedItem->private_file_id);
                    $source = $lockedItem->source_locator;
                    $target = $lockedItem->target_locator;
                    if ($lockedItem->status !== 'cut_over'
                        || ! is_array($source)
                        || ! is_array($target)
                        || ! $file
                        || $file->disk !== ($target['driver'] ?? null)
                        || $file->path !== ($target['path'] ?? null)) {
                        return 'skipped';
                    }

                    return $cleanup->recordWithDisposition(
                        (string) $source['driver'],
                        (string) $source['path'],
                        PrivateFileMigrationItem::class,
                        $lockedItem->id,
                        $lockedItem->source_metadata ?? [],
                        cleanupKind: 'retained_source',
                        context: ['retention' => ['run_id' => $run->id, 'approver' => $approver, 'window_closed' => true]],
                        reviveRetryableDeadLetter: true,
                    )->disposition;
                });
                $counts[$disposition]++;
            }
        });
        $queued = $counts['created'] + $counts['revived'];
        AuditLog::query()->create([
            'subject_type' => PrivateFileMigrationRun::class,
            'subject_id' => null,
            'action' => 'private_files.retention_cleanup_queued',
            'outcome' => 'success',
            'metadata' => array_merge(['run_id' => $run->id, 'approver' => $approver, 'eligible' => $eligible, 'queued' => $queued], $counts),
            'occurred_at' => now(),
        ]);
        $this->line(json_encode(array_merge([
            'writes' => true,
            'run_id' => $run->id,
            'eligible' => $eligible,
            'queued' => $queued,
            'approver' => $approver,
        ], $counts), JSON_THROW_ON_ERROR));

        return self::SUCCESS;
    }

    private function reject(string $reasonCode): int
    {
        $this->error(json_encode(['status' => 'rejected', 'reason_code' => $reasonCode], JSON_THROW_ON_ERROR));

        return self::FAILURE;
    }
}
