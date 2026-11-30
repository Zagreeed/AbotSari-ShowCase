<?php

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Contracts\CloudinaryClient;
use App\Enums\OutboxStatus;
use App\Models\OutboxEvent;
use App\Models\PrivateFile;
use App\Models\PrivateFileMigrationItem;
use App\Models\PrivateFileMigrationRun;
use App\Services\Files\PrivateFileCloudinaryMigration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function migrationCloudinaryFake(): CloudinaryClient
{
    return new class implements CloudinaryClient
    {
        public array $assets = [];

        public int $uploads = 0;

        public bool $corruptDownloads = false;

        public bool $deleteSucceeds = true;

        public mixed $onUpload = null;

        public function upload(string $bytes, array $options): array
        {
            $this->uploads++;
            $assetId = 'asset-'.$this->uploads;
            $this->assets[$assetId] = $bytes;
            if (is_callable($this->onUpload)) {
                ($this->onUpload)();
            }

            return [
                'asset_id' => $assetId,
                'public_id' => $options['public_id'],
                'resource_type' => $options['resource_type'],
                'type' => 'authenticated',
                'format' => $options['resource_type'] === 'image' ? 'jpg' : 'pdf',
                'version' => 1,
                'bytes' => strlen($bytes),
            ];
        }

        public function download(string $assetId): mixed
        {
            $stream = fopen('php://temp', 'w+b');
            fwrite($stream, $this->assets[$assetId].($this->corruptDownloads ? '-corrupt' : ''));
            rewind($stream);

            return $stream;
        }

        public function destroyByAssetId(string $assetId, bool $invalidate): array
        {
            if (! $this->deleteSucceeds) {
                return ['result' => 'failed'];
            }
            unset($this->assets[$assetId]);

            return ['result' => 'ok'];
        }

        public function destroyByPublicId(string $publicId, string $resourceType, string $deliveryType, bool $invalidate): array
        {
            return ['result' => 'ok'];
        }

        public function findByPublicId(string $publicId, string $resourceType, string $deliveryType): ?array
        {
            return null;
        }

        public function countAuthenticatedImagesByPrefix(string $prefix): int
        {
            return 0;
        }
    };
}

beforeEach(function () {
    Storage::fake('local');
    config()->set('private-files.cloudinary.cloud_name', 'offline-cloud');
    config()->set('private-files.cloudinary.api_key', 'offline-key');
    config()->set('private-files.cloudinary.api_secret', 'offline-secret');
    config()->set('private-files.cloudinary.folder', 'abotsari/offline');
    $this->cloudinary = migrationCloudinaryFake();
    app()->instance(CloudinaryClient::class, $this->cloudinary);
});

function localPrivateFile(string $path, string $bytes, array $overrides = []): PrivateFile
{
    Storage::disk('local')->put($path, $bytes);

    return PrivateFile::factory()->create(array_replace([
        'disk' => 'local',
        'path' => $path,
        'original_name' => str_ends_with($path, '.pdf') ? 'evidence.pdf' : 'evidence.jpg',
        'mime_type' => str_ends_with($path, '.pdf') ? 'application/pdf' : 'image/jpeg',
        'size_bytes' => strlen($bytes),
        'checksum_sha256' => hash('sha256', $bytes),
    ], $overrides));
}

it('plans mixed drivers and source failures without database or provider writes', function () {
    localPrivateFile('private/valid.jpg', 'valid');
    localPrivateFile('private/no-checksum.pdf', '%PDF-test', ['checksum_sha256' => null]);
    localPrivateFile('private/stale.jpg', 'actual', ['checksum_sha256' => hash('sha256', 'stale')]);
    PrivateFile::factory()->create(['disk' => 'local', 'path' => 'private/missing.jpg']);
    PrivateFile::factory()->create(['disk' => 'cloudinary', 'path' => 'abotsari/offline/already']);
    $deleted = localPrivateFile('private/deleted.jpg', 'deleted');
    $deleted->delete();

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'plan'])
        ->assertSuccessful()
        ->expectsOutputToContain('"writes":false');

    expect(app(PrivateFileCloudinaryMigration::class)->plan())->toMatchArray([
        'scanned' => 6,
        'eligible' => 2,
        'already_cloudinary' => 1,
        'soft_deleted' => 1,
        'missing_source' => 1,
        'checksum_missing' => 1,
        'checksum_mismatched' => 1,
    ]);

    expect(PrivateFileMigrationRun::count())->toBe(0)
        ->and(PrivateFileMigrationItem::count())->toBe(0)
        ->and($this->cloudinary->uploads)->toBe(0);
});

it('stages verifies resumes cuts over and rolls back while retaining both copies', function () {
    $file = localPrivateFile('private/migrate.jpg', 'image-bytes', ['checksum_sha256' => null]);

    $stageExit = $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->run();
    $run = PrivateFileMigrationRun::firstOrFail();
    $item = $run->items()->firstOrFail();
    expect($stageExit)->toBe(0)
        ->and($run->status)->toBe('verified')
        ->and($run->totals['verified'])->toBe(1)
        ->and($run->totals['local_source_retained'])->toBe(1)
        ->and($file->fresh()->disk)->toBe('local')
        ->and(Storage::disk('local')->get('private/migrate.jpg'))->toBe('image-bytes')
        ->and($item->status)->toBe('verified')
        ->and($item->target_metadata['resource_type'])->toBe('image')
        ->and($item->target_metadata['delivery_type'])->toBe('authenticated')
        ->and($this->cloudinary->uploads)->toBe(1);

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true, '--resume' => true, '--run' => $run->id])
        ->assertSuccessful();
    expect($this->cloudinary->uploads)->toBe(1);

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id, '--batch' => 1])
        ->assertSuccessful()
        ->expectsOutputToContain('"cut_over":1');
    $file->refresh();
    expect($file->disk)->toBe('cloudinary')
        ->and($file->checksum_sha256)->toBe(hash('sha256', 'image-bytes'))
        ->and(Storage::disk('local')->exists('private/migrate.jpg'))->toBeTrue();

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'rollback', '--execute' => true, '--run' => $run->id])
        ->assertSuccessful()
        ->expectsOutputToContain('"rolled_back":1');
    expect($file->fresh()->disk)->toBe('local')
        ->and($file->fresh()->path)->toBe('private/migrate.jpg')
        ->and($file->fresh()->checksum_sha256)->toBeNull()
        ->and($this->cloudinary->assets)->toHaveCount(1)
        ->and(Storage::disk('local')->exists('private/migrate.jpg'))->toBeTrue();
});

it('preserves source metadata while provider metadata stays authoritative through cutover and rollback', function () {
    $sourceMetadata = [
        'width' => 1280,
        'height' => 720,
        'metadata_stripped' => true,
        'asset_id' => 'source-must-not-win',
        'resource_type' => 'raw',
        'delivery_type' => 'upload',
        'format' => 'png',
        'version' => 999,
        'provider_bytes' => 1,
    ];
    $file = localPrivateFile('private/metadata.jpg', 'metadata-image', ['metadata' => $sourceMetadata]);

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])
        ->assertSuccessful();

    $run = PrivateFileMigrationRun::firstOrFail();
    $item = $run->items()->firstOrFail();
    $targetMetadata = $item->target_metadata;

    expect($item->source_metadata)->toBe($sourceMetadata)
        ->and($targetMetadata)->toBe([
            'width' => 1280,
            'height' => 720,
            'metadata_stripped' => true,
            'asset_id' => 'asset-1',
            'resource_type' => 'image',
            'delivery_type' => 'authenticated',
            'format' => 'jpg',
            'version' => 1,
            'provider_bytes' => strlen('metadata-image'),
        ]);

    $this->artisan('private-files:cloudinary-migrate', [
        'action' => 'cutover', '--execute' => true, '--run' => $run->id, '--batch' => 1,
    ])->assertSuccessful();

    expect($file->fresh()->metadata)->toBe($targetMetadata);

    $this->artisan('private-files:cloudinary-migrate', [
        'action' => 'rollback', '--execute' => true, '--run' => $run->id, '--batch' => 1,
    ])->assertSuccessful();

    expect($file->fresh()->metadata)->toBe($sourceMetadata)
        ->and($file->fresh()->disk)->toBe('local')
        ->and(Storage::disk('local')->get('private/metadata.jpg'))->toBe('metadata-image');
});

it('blocks cutover when any selected item failed verification prerequisites', function () {
    $file = localPrivateFile('private/stale.pdf', '%PDF-actual', ['checksum_sha256' => hash('sha256', 'stale')]);

    $stageExit = $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->run();
    $run = PrivateFileMigrationRun::firstOrFail();
    expect($stageExit)->toBe(1)
        ->and($run->status)->toBe('staging_failed')
        ->and($run->totals['checksum_mismatched'])->toBe(1);

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id])
        ->assertFailed()
        ->expectsOutputToContain('migration_not_fully_verified');
    expect($file->fresh()->disk)->toBe('local')->and($this->cloudinary->uploads)->toBe(0);
});

it('enforces mutation, batch, concurrency, resume, and production guards', function () {
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage'])->assertFailed()->expectsOutputToContain('execute_required');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'plan', '--batch' => 501])->assertFailed()->expectsOutputToContain('batch_out_of_bounds');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'plan', '--concurrency' => 5])->assertFailed()->expectsOutputToContain('concurrency_out_of_bounds');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true, '--resume' => true])->assertFailed()->expectsOutputToContain('resume_run_required');
});

it('keeps retention cleanup dry by default and requires a closed window and named approver', function () {
    $file = localPrivateFile('private/retain.jpg', 'retain');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertSuccessful();
    $run = PrivateFileMigrationRun::firstOrFail();
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id])->assertSuccessful();

    $this->artisan('private-files:retention-cleanup', ['--run' => $run->id])
        ->assertSuccessful()->expectsOutputToContain('"writes":false');
    expect(OutboxEvent::where('event_type', 'private_file.delete')->count())->toBe(0);

    $this->artisan('private-files:retention-cleanup', ['--run' => $run->id, '--execute' => true, '--approver' => 'Owner'])
        ->assertFailed()->expectsOutputToContain('retention_window_open');
    $this->artisan('private-files:retention-cleanup', ['--run' => $run->id, '--execute' => true, '--retention-window-closed' => true])
        ->assertFailed()->expectsOutputToContain('named_approver_required');
    $this->artisan('private-files:retention-cleanup', [
        '--run' => $run->id,
        '--execute' => true,
        '--retention-window-closed' => true,
        '--approver' => 'Owner',
    ])->assertSuccessful()->expectsOutputToContain('"queued":1');
    expect(OutboxEvent::where('event_type', 'private_file.delete')->count())->toBe(1)
        ->and(Storage::disk('local')->exists('private/retain.jpg'))->toBeTrue();
});

it('claims staging atomically so a re-entrant worker cannot duplicate the upload', function () {
    localPrivateFile('private/claimed.jpg', 'claimed');
    $migration = app(PrivateFileCloudinaryMigration::class);
    $run = $migration->createRun();
    $this->cloudinary->onUpload = function () use ($migration, $run): void {
        $migration->stage($run->fresh(), 1);
    };

    $run = $migration->stage($run, 1);

    expect($this->cloudinary->uploads)->toBe(1)
        ->and($run->status)->toBe('verified')
        ->and($run->items()->firstOrFail()->attempts)->toBe(1)
        ->and($run->items()->firstOrFail()->target_locator)->toBeArray();
});

it('compensates an upload when the claimant loses the staging state before persistence', function () {
    localPrivateFile('private/lost-claim.jpg', 'claimed');
    $migration = app(PrivateFileCloudinaryMigration::class);
    $run = $migration->createRun();
    $winnerTarget = [
        'driver' => 'cloudinary',
        'path' => 'abotsari/offline/winner',
        'metadata' => ['asset_id' => 'winner', 'resource_type' => 'image', 'delivery_type' => 'authenticated'],
    ];
    $this->cloudinary->onUpload = function () use ($run, $winnerTarget): void {
        $run->items()->firstOrFail()->update([
            'status' => 'verified',
            'target_locator' => $winnerTarget,
            'target_metadata' => $winnerTarget['metadata'],
        ]);
    };

    $migration->stage($run, 1);

    expect($this->cloudinary->uploads)->toBe(1)
        ->and($this->cloudinary->assets)->toBeEmpty()
        ->and($run->items()->firstOrFail()->target_locator)->toBe($winnerTarget);
});

it('clears an immediately deleted mismatched target and resumes with a fresh upload', function () {
    localPrivateFile('private/mismatch.jpg', 'expected');
    $this->cloudinary->corruptDownloads = true;

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertFailed();
    $run = PrivateFileMigrationRun::firstOrFail();
    $item = $run->items()->firstOrFail();
    expect($item->status)->toBe('failed')
        ->and($item->error_code)->toBe('migration_verification_mismatch')
        ->and($item->target_locator)->toBeNull()
        ->and($this->cloudinary->assets)->toBeEmpty();

    $this->cloudinary->corruptDownloads = false;
    $this->artisan('private-files:cloudinary-migrate', [
        'action' => 'stage', '--execute' => true, '--resume' => true, '--run' => $run->id,
    ])->assertSuccessful();

    expect($run->items()->firstOrFail()->status)->toBe('verified')
        ->and($this->cloudinary->uploads)->toBe(2);
});

it('atomically hands failed mismatch deletion to cleanup and clears the target ledger', function () {
    localPrivateFile('private/deferred-mismatch.jpg', 'expected');
    $this->cloudinary->corruptDownloads = true;
    $this->cloudinary->deleteSucceeds = false;

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertFailed();

    $item = PrivateFileMigrationItem::firstOrFail();
    $event = OutboxEvent::where('event_type', 'private_file.delete')->firstOrFail();
    expect($item->target_locator)->toBeNull()
        ->and($item->target_metadata)->toBeNull()
        ->and($event->payload['cleanup_kind'])->toBe('mismatched_target')
        ->and($event->aggregate_id)->toBe($item->id);

    $this->cloudinary->corruptDownloads = false;
    $this->cloudinary->deleteSucceeds = true;
    $this->artisan('private-files:cloudinary-migrate', [
        'action' => 'stage', '--execute' => true, '--resume' => true, '--run' => $item->run_id,
    ])->assertSuccessful();
    expect($item->fresh()->status)->toBe('verified')
        ->and($this->cloudinary->uploads)->toBe(2);
});

it('continues cutover after one source changed and reports refreshed failed totals', function () {
    $first = localPrivateFile('private/cutover-a.jpg', 'a');
    $second = localPrivateFile('private/cutover-b.jpg', 'b');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertSuccessful();
    $run = PrivateFileMigrationRun::firstOrFail();
    $first->update(['path' => 'private/changed.jpg']);

    $this->artisan('private-files:cloudinary-migrate', [
        'action' => 'cutover', '--execute' => true, '--run' => $run->id, '--batch' => 1,
    ])->assertFailed()->expectsOutputToContain('"status":"cutover_failed"');

    expect($run->fresh()->status)->toBe('cutover_failed')
        ->and($run->fresh()->totals['failed'])->toBe(1)
        ->and($run->fresh()->totals['verified'])->toBe(2)
        ->and($run->fresh()->totals['cut_over'])->toBe(1)
        ->and($run->items()->where('private_file_id', $first->id)->firstOrFail()->error_code)->toBe('migration_source_changed')
        ->and($second->fresh()->disk)->toBe('cloudinary');
});

it('cancels queued retained-source cleanup in the same rollback transaction', function () {
    $file = localPrivateFile('private/rollback-cancel.jpg', 'source');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertSuccessful();
    $run = PrivateFileMigrationRun::firstOrFail();
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id])->assertSuccessful();
    $this->artisan('private-files:retention-cleanup', [
        '--run' => $run->id, '--execute' => true, '--retention-window-closed' => true, '--approver' => 'Owner',
    ])->assertSuccessful();

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'rollback', '--execute' => true, '--run' => $run->id])->assertSuccessful();

    expect(OutboxEvent::firstOrFail()->status)->toBe(OutboxStatus::Cancelled)
        ->and($file->fresh()->disk)->toBe('local')
        ->and(Storage::disk('local')->exists('private/rollback-cancel.jpg'))->toBeTrue();
});

it('blocks rollback once retained-source deletion is processing or processed', function (OutboxStatus $status) {
    localPrivateFile('private/rollback-blocked.jpg', 'source');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertSuccessful();
    $run = PrivateFileMigrationRun::firstOrFail();
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id])->assertSuccessful();
    $this->artisan('private-files:retention-cleanup', [
        '--run' => $run->id, '--execute' => true, '--retention-window-closed' => true, '--approver' => 'Owner',
    ])->assertSuccessful();
    OutboxEvent::firstOrFail()->update([
        'status' => $status,
        'processing_started_at' => $status === OutboxStatus::Processing ? now() : null,
        'processed_at' => $status === OutboxStatus::Processed ? now() : null,
    ]);

    $this->artisan('private-files:cloudinary-migrate', ['action' => 'rollback', '--execute' => true, '--run' => $run->id])
        ->assertFailed()->expectsOutputToContain('migration_source_cleanup_irreversible');
})->with([OutboxStatus::Processing, OutboxStatus::Processed]);

it('cancels a stale retained-source event without deleting the source', function () {
    localPrivateFile('private/stale-cleanup.jpg', 'source');
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'stage', '--execute' => true])->assertSuccessful();
    $run = PrivateFileMigrationRun::firstOrFail();
    $this->artisan('private-files:cloudinary-migrate', ['action' => 'cutover', '--execute' => true, '--run' => $run->id])->assertSuccessful();
    $this->artisan('private-files:retention-cleanup', [
        '--run' => $run->id, '--execute' => true, '--retention-window-closed' => true, '--approver' => 'Owner',
    ])->assertSuccessful();
    $run->items()->firstOrFail()->update(['status' => 'rolled_back']);

    app(DispatchNotificationOutbox::class)->handle(OutboxEvent::firstOrFail()->id);

    expect(OutboxEvent::firstOrFail()->status)->toBe(OutboxStatus::Cancelled)
        ->and(Storage::disk('local')->exists('private/stale-cleanup.jpg'))->toBeTrue();
});

it('chunks retention cleanup and revives only exhausted retryable dead letters', function () {
    $run = PrivateFileMigrationRun::query()->create([
        'source_driver' => 'local',
        'target_driver' => 'cloudinary',
        'status' => 'cut_over',
    ]);
    foreach (range(1, 101) as $index) {
        $file = PrivateFile::factory()->create([
            'disk' => 'cloudinary',
            'path' => "abotsari/offline/retention/{$index}",
            'metadata' => ['asset_id' => "asset-{$index}", 'resource_type' => 'image', 'delivery_type' => 'authenticated'],
        ]);
        $run->items()->create([
            'private_file_id' => $file->id,
            'source_locator' => ['driver' => 'local', 'path' => "private/retention-{$index}.jpg"],
            'source_metadata' => [],
            'target_locator' => ['driver' => 'cloudinary', 'path' => $file->path, 'metadata' => $file->metadata],
            'target_metadata' => $file->metadata,
            'status' => 'cut_over',
        ]);
    }
    $arguments = [
        '--run' => $run->id, '--execute' => true, '--retention-window-closed' => true, '--approver' => 'Owner',
    ];

    expect(Artisan::call('private-files:retention-cleanup', $arguments))->toBe(0);
    expect(json_decode(trim(Artisan::output()), true, flags: JSON_THROW_ON_ERROR))->toMatchArray(['created' => 101]);
    $events = OutboxEvent::orderBy('id')->get();
    $events[0]->update([
        'status' => OutboxStatus::DeadLetter,
        'attempts' => 8,
        'dead_lettered_at' => now(),
        'last_error' => 'provider_unavailable',
    ]);
    $events[1]->update([
        'status' => OutboxStatus::DeadLetter,
        'attempts' => 1,
        'dead_lettered_at' => now(),
        'last_error' => 'provider_request_rejected',
    ]);

    expect(Artisan::call('private-files:retention-cleanup', $arguments))->toBe(0);
    expect(json_decode(trim(Artisan::output()), true, flags: JSON_THROW_ON_ERROR))->toMatchArray([
        'queued' => 1,
        'revived' => 1,
        'already_queued' => 99,
        'skipped' => 1,
    ]);

    expect($events[0]->fresh()->status)->toBe(OutboxStatus::Pending)
        ->and($events[0]->fresh()->attempts)->toBe(0)
        ->and($events[0]->fresh()->dead_lettered_at)->toBeNull()
        ->and($events[1]->fresh()->status)->toBe(OutboxStatus::DeadLetter)
        ->and(OutboxEvent::count())->toBe(101);
});

it('preserves null-aggregate cleanup events through the Cloudinary migration rollback', function () {
    $event = OutboxEvent::query()->create([
        'aggregate_type' => 'unpersisted_private_file',
        'aggregate_id' => null,
        'event_type' => 'private_file.delete',
        'deduplication_key' => 'schema-null-aggregate',
        'payload' => ['locator' => ['driver' => 'cloudinary', 'path' => 'staged/orphan', 'metadata' => []]],
        'status' => OutboxStatus::Failed,
        'attempts' => 3,
        'available_at' => now()->addMinute(),
        'last_error' => 'provider_unavailable',
    ]);
    $migration = require database_path('migrations/2026_08_31_000001_prepare_cloudinary_private_file_operations.php');

    $migration->down();
    $rolledBack = OutboxEvent::query()->findOrFail($event->id);
    expect($rolledBack->aggregate_type)->toBe(OutboxEvent::class)
        ->and($rolledBack->aggregate_id)->toBe($event->id)
        ->and($rolledBack->payload)->toBe($event->payload)
        ->and($rolledBack->deduplication_key)->toBe('schema-null-aggregate')
        ->and($rolledBack->status)->toBe(OutboxStatus::Failed)
        ->and($rolledBack->attempts)->toBe(3);

    $migration->up();
    expect(OutboxEvent::query()->findOrFail($event->id)->aggregate_id)->toBe($event->id);
});
