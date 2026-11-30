<?php

namespace App\Services\Files;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Contracts\CloudinaryClient;
use App\Contracts\PrivateFileStore;
use App\Enums\OutboxStatus;
use App\Models\PrivateFile;
use App\Models\PrivateFileMigrationRun;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

final class CloudinaryPhaseFourVerification
{
    public function __construct(
        private CloudinaryClient $cloudinary,
        private PrivateFileStore $files,
        private PrivateDocumentStorage $documents,
        private PrivateFileCloudinaryMigration $migration,
        private QueuePrivateFileCleanup $cleanup,
    ) {}

    /** @return array{status: string, uploaded: int, migrated: int, rolled_back: int, local_sources_retained: int} */
    public function smoke(): array
    {
        $configuration = $this->validatedConfiguration();
        config()->set('filesystems.disks.local.root', $configuration['local_root']);
        Storage::forgetDisk('local');

        $tracked = [];
        $run = null;
        $primaryFailure = null;
        $cleanupFailures = [];
        $result = null;

        try {
            config()->set('private-files.driver', 'cloudinary');
            $stagedProbe = $this->stageFixture($configuration['fixtures'][0]);
            $probeLocator = $stagedProbe->locator();
            $tracked[$probeLocator['path']] = $probeLocator['metadata'];
            $probe = $stagedProbe->persist(null);
            $stream = $this->files->readStream('cloudinary', $probe->path, $probe->metadata ?? []);
            if (! is_resource($stream)) {
                throw new RuntimeException('phase4_cloudinary_read_failed');
            }
            try {
                if (! hash_equals((string) $probe->checksum_sha256, hash('sha256', stream_get_contents($stream)))) {
                    throw new RuntimeException('phase4_cloudinary_checksum_mismatch');
                }
            } finally {
                fclose($stream);
            }

            $event = $this->cleanup->record('cloudinary', $probe->path, PrivateFile::class, $probe->id, $probe->metadata ?? []);
            $this->cleanup->process($event->id);
            if ($event->fresh()->status !== OutboxStatus::Processed) {
                throw new RuntimeException('phase4_queued_cleanup_failed');
            }

            config()->set('private-files.driver', 'local');
            $localFiles = [
                $this->persistFixture($configuration['fixtures'][0]),
                $this->persistFixture($configuration['fixtures'][1]),
            ];
            $run = $this->migration->createRun(array_map(fn (PrivateFile $file): int => $file->id, $localFiles));
            $run = $this->migration->stage($run, 1);
            if ($run->status !== 'verified') {
                throw new RuntimeException('phase4_migration_stage_failed');
            }
            $this->trackMigrationTargets($run, $tracked);
            $run = $this->migration->cutover($run, 1);
            if ($run->status !== 'cut_over') {
                throw new RuntimeException('phase4_migration_cutover_failed');
            }
            $run = $this->migration->rollback($run, 1);
            $totals = $run->totals ?? [];
            if (($totals['rolled_back'] ?? null) !== 2 || ($totals['local_source_retained'] ?? null) !== 2) {
                throw new RuntimeException('phase4_migration_rollback_failed');
            }
            foreach ($localFiles as $file) {
                $current = $file->fresh();
                if ($current?->disk !== 'local' || ! Storage::disk('local')->exists((string) $current->path)) {
                    throw new RuntimeException('phase4_local_source_not_retained');
                }
            }

            $result = [
                'status' => 'passed',
                'uploaded' => 1,
                'migrated' => (int) ($totals['copied'] ?? 0),
                'rolled_back' => (int) ($totals['rolled_back'] ?? 0),
                'local_sources_retained' => (int) ($totals['local_source_retained'] ?? 0),
            ];
        } catch (Throwable $exception) {
            $primaryFailure = $exception;
        } finally {
            if ($run instanceof PrivateFileMigrationRun) {
                try {
                    $run = $run->fresh();
                    $this->trackMigrationTargets($run, $tracked);
                    $this->migration->rollback($run, 1);
                } catch (Throwable $exception) {
                    $cleanupFailures[] = $exception;
                }
            }
            config()->set('private-files.driver', 'cloudinary');
            foreach ($tracked as $path => $metadata) {
                try {
                    $event = $this->cleanup->record('cloudinary', $path, self::class, null, $metadata);
                    $this->cleanup->process($event->id);
                    if ($event->fresh()->status !== OutboxStatus::Processed) {
                        $cleanupFailures[] = new RuntimeException('phase4_queued_cleanup_failed');
                    }
                } catch (Throwable $exception) {
                    $cleanupFailures[] = $exception;
                }
                try {
                    if (! $this->files->delete('cloudinary', $path, $metadata)) {
                        $cleanupFailures[] = new RuntimeException('phase4_direct_cleanup_failed');
                    }
                } catch (Throwable $exception) {
                    $cleanupFailures[] = $exception;
                }
            }
        }

        if ($primaryFailure instanceof Throwable) {
            throw $primaryFailure;
        }
        if ($cleanupFailures !== []) {
            throw new RuntimeException('phase4_cleanup_failed', previous: $cleanupFailures[0]);
        }

        return $result ?? throw new RuntimeException('phase4_smoke_failed');
    }

    /** @return array{status: string, remaining: int} */
    public function reconcile(): array
    {
        $configuration = $this->validatedConfiguration();
        $remaining = $this->cloudinary->countAuthenticatedImagesByPrefix($configuration['folder']);

        return ['status' => $remaining === 0 ? 'passed' : 'failed', 'remaining' => $remaining];
    }

    /** @return array{folder: string, local_root: string, fixtures: array{string, string}} */
    private function validatedConfiguration(): array
    {
        if (app()->environment('production')) {
            throw new RuntimeException('phase4_production_forbidden');
        }
        if (config('cloudinary-phase4.attestations.staging_test') !== '1'
            || config('cloudinary-phase4.attestations.confirmed') !== '1') {
            throw new RuntimeException('phase4_attestation_required');
        }
        $uuid = (string) config('cloudinary-phase4.run_uuid');
        if (! Str::isUuid($uuid)) {
            throw new RuntimeException('phase4_run_uuid_invalid');
        }
        $database = (string) config('cloudinary-phase4.database.path');
        $expectedDatabase = database_path("cloudinary-phase4-{$uuid}.sqlite");
        if (config('cloudinary-phase4.database.connection') !== 'sqlite'
            || config('database.default') !== 'sqlite'
            || config('database.connections.sqlite.database') !== $database
            || ! is_file($database)
            || realpath($database) !== realpath($expectedDatabase)) {
            throw new RuntimeException('phase4_database_isolation_invalid');
        }
        $localRoot = (string) config('cloudinary-phase4.local_root');
        $expectedLocalRoot = storage_path("app/private/cloudinary-phase4/{$uuid}");
        if ($localRoot === '' || $this->normalizedPath($localRoot) !== $this->normalizedPath($expectedLocalRoot)) {
            throw new RuntimeException('phase4_local_root_invalid');
        }
        $fixtures = [
            (string) config('cloudinary-phase4.fixtures.image_v1'),
            (string) config('cloudinary-phase4.fixtures.image_v2'),
        ];
        if (collect($fixtures)->contains(fn (string $fixture): bool => ! is_file($fixture))) {
            throw new RuntimeException('phase4_fixture_missing');
        }
        if (config('cloudinary-phase4.default_private_files_driver') !== 'local') {
            throw new RuntimeException('phase4_local_default_required');
        }
        $cloudName = (string) config('cloudinary-phase4.credentials.cloud_name');
        $apiKey = (string) config('cloudinary-phase4.credentials.api_key');
        $apiSecret = (string) config('cloudinary-phase4.credentials.api_secret');
        $legacy = parse_url((string) config('cloudinary-phase4.credentials.legacy_url'));
        if ($cloudName === '' || $apiKey === '' || $apiSecret === '' || ! is_array($legacy)
            || rawurldecode((string) ($legacy['host'] ?? '')) !== $cloudName
            || rawurldecode((string) ($legacy['user'] ?? '')) !== $apiKey
            || rawurldecode((string) ($legacy['pass'] ?? '')) !== $apiSecret) {
            throw new RuntimeException('phase4_credentials_mismatch');
        }
        $folder = trim((string) config('cloudinary-phase4.folder'), '/');
        if (! str_ends_with($folder, "/phase4/{$uuid}")
            || preg_match('/(^|[\\/_.-])(prod|production|live)([\\/_.-]|$)/i', $cloudName.' '.$folder) === 1) {
            throw new RuntimeException('phase4_folder_invalid');
        }
        foreach (['connect', 'request'] as $timeout) {
            $value = config("cloudinary-phase4.timeouts.{$timeout}");
            if (! is_int($value) || $value < 1 || $value > 30) {
                throw new RuntimeException('phase4_timeout_invalid');
            }
        }

        return ['folder' => $folder, 'local_root' => $localRoot, 'fixtures' => $fixtures];
    }

    private function persistFixture(string $path): PrivateFile
    {
        return $this->stageFixture($path)->persist(null);
    }

    private function stageFixture(string $path): StagedPrivateUpload
    {
        return StagedPrivateUpload::document($this->documents, new UploadedFile($path, basename($path), null, null, true));
    }

    /** @param array<string, array<string, mixed>> $tracked */
    private function trackMigrationTargets(PrivateFileMigrationRun $run, array &$tracked): void
    {
        foreach ($run->items()->get() as $item) {
            $target = $item->target_locator;
            if (is_array($target) && is_string($target['path'] ?? null)) {
                $tracked[$target['path']] = is_array($target['metadata'] ?? null) ? $target['metadata'] : [];
            }
        }
    }

    private function normalizedPath(string $path): string
    {
        return strtolower(str_replace('\\', '/', rtrim($path, '\\/')));
    }
}
