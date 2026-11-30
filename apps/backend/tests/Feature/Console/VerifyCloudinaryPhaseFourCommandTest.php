<?php

use App\Contracts\CloudinaryClient;
use App\Contracts\PrivateFileStore;
use App\Exceptions\PrivateFileOperationException;
use App\Services\Files\CloudinaryPhaseFourVerification;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

function phaseFourCloudinaryFake(): CloudinaryClient
{
    return new class implements CloudinaryClient
    {
        /** @var array<string, array{public_id: string, bytes: string, resource_type: string, type: string}> */
        public array $assets = [];

        /** @var list<bool|Throwable> */
        public array $deleteResults = [];

        public ?Throwable $downloadFailure = null;

        private int $sequence = 0;

        public function upload(string $bytes, array $options): array
        {
            $assetId = 'asset-'.++$this->sequence;
            $this->assets[$assetId] = [
                'public_id' => $options['public_id'],
                'bytes' => $bytes,
                'resource_type' => $options['resource_type'],
                'type' => $options['type'],
            ];

            return [
                'asset_id' => $assetId,
                'public_id' => $options['public_id'],
                'resource_type' => $options['resource_type'],
                'type' => $options['type'],
                'format' => 'png',
                'version' => 1,
                'bytes' => strlen($bytes),
            ];
        }

        public function download(string $assetId): mixed
        {
            if ($this->downloadFailure instanceof Throwable) {
                throw $this->downloadFailure;
            }
            $stream = fopen('php://temp', 'w+b');
            fwrite($stream, $this->assets[$assetId]['bytes']);
            rewind($stream);

            return $stream;
        }

        public function destroyByAssetId(string $assetId, bool $invalidate): array
        {
            $result = array_shift($this->deleteResults) ?? true;
            if ($result instanceof Throwable) {
                throw $result;
            }
            if (! $result) {
                return ['result' => 'failed'];
            }
            unset($this->assets[$assetId]);

            return ['result' => 'ok'];
        }

        public function destroyByPublicId(string $publicId, string $resourceType, string $deliveryType, bool $invalidate): array
        {
            foreach ($this->assets as $assetId => $asset) {
                if ($asset['public_id'] === $publicId) {
                    unset($this->assets[$assetId]);
                }
            }

            return ['result' => 'ok'];
        }

        public function findByPublicId(string $publicId, string $resourceType, string $deliveryType): ?array
        {
            return null;
        }

        public function countAuthenticatedImagesByPrefix(string $prefix): int
        {
            return collect($this->assets)->filter(
                fn (array $asset): bool => $asset['resource_type'] === 'image'
                    && $asset['type'] === 'authenticated'
                    && str_starts_with($asset['public_id'], rtrim($prefix, '/').'/'),
            )->count();
        }
    };
}

beforeEach(function () {
    Http::preventStrayRequests();
    $this->phaseFourUuid = (string) Str::uuid();
    $this->phaseFourDatabase = database_path("cloudinary-phase4-{$this->phaseFourUuid}.sqlite");
    File::put($this->phaseFourDatabase, '');
    config()->set('database.default', 'sqlite');
    config()->set('database.connections.sqlite.database', $this->phaseFourDatabase);
    DB::purge('sqlite');
    Artisan::call('migrate:fresh', ['--force' => true, '--no-interaction' => true]);

    $this->phaseFourFixtureUploads = [UploadedFile::fake()->image('first.png'), UploadedFile::fake()->image('second.png')];
    $fixturePaths = array_map(fn (UploadedFile $file): string => $file->getRealPath(), $this->phaseFourFixtureUploads);
    $folder = "abotsari-staging/phase4/{$this->phaseFourUuid}";
    $localRoot = storage_path("app/private/cloudinary-phase4/{$this->phaseFourUuid}");
    config()->set([
        'cloudinary-phase4.attestations.staging_test' => '1',
        'cloudinary-phase4.attestations.confirmed' => '1',
        'cloudinary-phase4.run_uuid' => $this->phaseFourUuid,
        'cloudinary-phase4.database.connection' => 'sqlite',
        'cloudinary-phase4.database.path' => $this->phaseFourDatabase,
        'cloudinary-phase4.local_root' => $localRoot,
        'cloudinary-phase4.fixtures.image_v1' => $fixturePaths[0],
        'cloudinary-phase4.fixtures.image_v2' => $fixturePaths[1],
        'cloudinary-phase4.folder' => $folder,
        'cloudinary-phase4.credentials.cloud_name' => 'staging-cloud',
        'cloudinary-phase4.credentials.api_key' => 'staging-key',
        'cloudinary-phase4.credentials.api_secret' => 'staging-secret',
        'cloudinary-phase4.credentials.legacy_url' => 'cloudinary://staging-key:staging-secret@staging-cloud',
        'cloudinary-phase4.timeouts.connect' => 3,
        'cloudinary-phase4.timeouts.request' => 15,
        'cloudinary-phase4.default_private_files_driver' => 'local',
        'private-files.cloudinary.cloud_name' => 'staging-cloud',
        'private-files.cloudinary.api_key' => 'staging-key',
        'private-files.cloudinary.api_secret' => 'staging-secret',
        'private-files.cloudinary.folder' => $folder,
    ]);
    $this->phaseFourCloudinary = phaseFourCloudinaryFake();
    app()->forgetInstance(PrivateFileStore::class);
    app()->instance(CloudinaryClient::class, $this->phaseFourCloudinary);
});

afterEach(function () {
    DB::disconnect('sqlite');
    DB::purge('sqlite');
    File::delete($this->phaseFourDatabase);
    File::deleteDirectory(storage_path("app/private/cloudinary-phase4/{$this->phaseFourUuid}"));
});

it('runs the fake-driven smoke and leaves the provider prefix empty', function () {
    expect(Artisan::call('private-files:cloudinary-phase4-verify', ['action' => 'smoke']))->toBe(0);
    $output = json_decode(trim(Artisan::output()), true, flags: JSON_THROW_ON_ERROR);

    expect($output)->toBe([
        'status' => 'passed',
        'uploaded' => 1,
        'migrated' => 2,
        'rolled_back' => 2,
        'local_sources_retained' => 2,
    ])->and($this->phaseFourCloudinary->assets)->toBeEmpty();
});

it('reconciles with count-only sanitized output', function () {
    $this->phaseFourCloudinary->assets['inside'] = [
        'public_id' => config('cloudinary-phase4.folder').'/store-applications/inside',
        'bytes' => 'inside',
        'resource_type' => 'image',
        'type' => 'authenticated',
    ];
    $this->phaseFourCloudinary->assets['outside'] = [
        'public_id' => 'another-prefix/outside',
        'bytes' => 'outside',
        'resource_type' => 'image',
        'type' => 'authenticated',
    ];

    expect(Artisan::call('private-files:cloudinary-phase4-verify', ['action' => 'reconcile']))->toBe(1)
        ->and(json_decode(trim(Artisan::output()), true, flags: JSON_THROW_ON_ERROR))->toBe([
            'status' => 'failed',
            'remaining' => 1,
        ]);
    expect(Artisan::output())->not->toContain('inside', 'outside', 'public_id');
});

it('rejects missing attestations and invalid database isolation for both actions', function (string $action, string $configuration, mixed $value, string $reason) {
    config()->set($configuration, $value);

    expect(Artisan::call('private-files:cloudinary-phase4-verify', ['action' => $action]))->toBe(1)
        ->and(json_decode(trim(Artisan::output()), true, flags: JSON_THROW_ON_ERROR))->toBe([
            'status' => 'failed',
            'reason' => $reason,
        ]);
})->with([
    'smoke attestation' => ['smoke', 'cloudinary-phase4.attestations.confirmed', '0', 'phase4_attestation_required'],
    'reconcile database' => ['reconcile', 'cloudinary-phase4.database.path', ':memory:', 'phase4_database_isolation_invalid'],
]);

it('uses direct deletion after queued cleanup fails', function () {
    $this->phaseFourCloudinary->deleteResults = [false, true];

    expect(fn () => app(CloudinaryPhaseFourVerification::class)->smoke())
        ->toThrow(RuntimeException::class, 'phase4_queued_cleanup_failed');
    expect($this->phaseFourCloudinary->assets)->toBeEmpty();
});

it('preserves the primary failure while still attempting every cleanup path', function () {
    $primary = new PrivateFileOperationException('primary_failure_marker', false);
    $this->phaseFourCloudinary->downloadFailure = $primary;
    $this->phaseFourCloudinary->deleteResults = [false, false];

    try {
        app(CloudinaryPhaseFourVerification::class)->smoke();
        $this->fail('The smoke rehearsal should have failed.');
    } catch (Throwable $exception) {
        expect($exception)->toBe($primary)
            ->and($exception->getMessage())->toBe('primary_failure_marker')
            ->and($this->phaseFourCloudinary->deleteResults)->toBeEmpty();
    }
});
