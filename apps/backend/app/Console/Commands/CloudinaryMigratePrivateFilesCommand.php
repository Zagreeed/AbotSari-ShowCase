<?php

namespace App\Console\Commands;

use App\Exceptions\PrivateFileOperationException;
use App\Models\PrivateFileMigrationRun;
use App\Services\Files\PrivateFileCloudinaryMigration;
use Illuminate\Console\Command;
use Throwable;

final class CloudinaryMigratePrivateFilesCommand extends Command
{
    protected $signature = 'private-files:cloudinary-migrate
        {action=plan : plan, stage, cutover, or rollback}
        {--run= : Existing migration run UUID}
        {--batch=100 : Rows per bounded database batch}
        {--concurrency=2 : Bounded provider worker count}
        {--resume : Resume an existing run without repeating verified writes}
        {--limit= : Limit the stable ID-ordered inventory}
        {--file=* : Restrict inventory to repeatable private-file IDs}
        {--execute : Permit database or provider mutations}
        {--allow-production : Separately authorize a production mutation}';

    protected $description = 'Plan, stage, cut over, or roll back local private files to Cloudinary authenticated storage.';

    public function handle(PrivateFileCloudinaryMigration $migration): int
    {
        $action = strtolower((string) $this->argument('action'));
        if (! in_array($action, ['plan', 'stage', 'cutover', 'rollback'], true)) {
            return $this->reject('unsupported_action');
        }
        $batch = filter_var($this->option('batch'), FILTER_VALIDATE_INT);
        $concurrency = filter_var($this->option('concurrency'), FILTER_VALIDATE_INT);
        $limit = $this->option('limit') === null ? null : filter_var($this->option('limit'), FILTER_VALIDATE_INT);
        if ($batch === false || $batch < 1 || $batch > 500) {
            return $this->reject('batch_out_of_bounds');
        }
        if ($concurrency === false || $concurrency < 1 || $concurrency > 4) {
            return $this->reject('concurrency_out_of_bounds');
        }
        if ($limit !== null && ($limit === false || $limit < 1)) {
            return $this->reject('limit_out_of_bounds');
        }
        $fileIds = [];
        foreach ((array) $this->option('file') as $fileId) {
            if (filter_var($fileId, FILTER_VALIDATE_INT) === false || (int) $fileId < 1) {
                return $this->reject('file_id_invalid');
            }
            $fileIds[] = (int) $fileId;
        }
        $fileIds = array_values(array_unique($fileIds));

        if ($action === 'plan') {
            $this->line(json_encode(['action' => 'plan', 'writes' => false, 'totals' => $migration->plan($fileIds, $limit)], JSON_THROW_ON_ERROR));

            return self::SUCCESS;
        }
        if (! $this->option('execute')) {
            return $this->reject('execute_required');
        }
        if (app()->environment('production') && ! $this->option('allow-production')) {
            return $this->reject('production_authorization_required');
        }

        try {
            $run = $this->resolveRun($migration, $action, $fileIds, $limit);
            $run = match ($action) {
                'stage' => $migration->stage($run, $batch),
                'cutover' => $migration->cutover($run, $batch),
                'rollback' => $migration->rollback($run, $batch),
            };
            $this->line(json_encode([
                'action' => $action,
                'run_id' => $run->id,
                'status' => $run->status,
                'batch' => $batch,
                'concurrency' => $concurrency,
                'totals' => $migration->totals($run),
            ], JSON_THROW_ON_ERROR));

            return in_array($run->status, ['staging_failed', 'cutover_failed'], true) ? self::FAILURE : self::SUCCESS;
        } catch (Throwable $exception) {
            $code = $exception instanceof PrivateFileOperationException ? $exception->reasonCode : 'migration_failed';

            return $this->reject($code);
        }
    }

    /** @param list<int> $fileIds */
    private function resolveRun(PrivateFileCloudinaryMigration $migration, string $action, array $fileIds, ?int $limit): PrivateFileMigrationRun
    {
        $runId = $this->option('run');
        if (is_string($runId) && $runId !== '') {
            return PrivateFileMigrationRun::query()->findOrFail($runId);
        }
        if ($action !== 'stage') {
            throw new PrivateFileOperationException('run_required', false);
        }
        if ($this->option('resume')) {
            throw new PrivateFileOperationException('resume_run_required', false);
        }

        return $migration->createRun($fileIds, $limit);
    }

    private function reject(string $reasonCode): int
    {
        $this->error(json_encode(['status' => 'rejected', 'reason_code' => $reasonCode], JSON_THROW_ON_ERROR));

        return self::FAILURE;
    }
}
