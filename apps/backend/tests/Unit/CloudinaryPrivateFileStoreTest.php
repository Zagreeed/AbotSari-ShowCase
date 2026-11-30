<?php

use App\Contracts\CloudinaryClient;
use App\Exceptions\PrivateFileOperationException;
use App\Services\Files\CloudinaryPrivateFileStore;
use Illuminate\Support\Str;

function cloudinaryClientFake(array $uploads = [], array $downloads = [], array $deletes = [], array $lookups = []): CloudinaryClient
{
    return new class($uploads, $downloads, $deletes, $lookups) implements CloudinaryClient
    {
        public array $uploadCalls = [];

        public array $downloadCalls = [];

        public array $deleteCalls = [];

        public array $lookupCalls = [];

        public function __construct(private array $uploads, private array $downloads, private array $deletes, private array $lookups) {}

        public function upload(string $bytes, array $options): array
        {
            $this->uploadCalls[] = compact('bytes', 'options');
            $result = array_shift($this->uploads);
            if ($result instanceof Throwable) {
                throw $result;
            }

            if (is_callable($result)) {
                return $result($bytes, $options);
            }

            return $result;
        }

        public function download(string $assetId): mixed
        {
            $this->downloadCalls[] = $assetId;
            $result = array_shift($this->downloads);
            if ($result instanceof Throwable) {
                throw $result;
            }
            $stream = fopen('php://temp', 'w+b');
            fwrite($stream, (string) $result);
            rewind($stream);

            return $stream;
        }

        public function destroyByAssetId(string $assetId, bool $invalidate): array
        {
            $this->deleteCalls[] = compact('assetId', 'invalidate');
            $result = array_shift($this->deletes);
            if ($result instanceof Throwable) {
                throw $result;
            }

            return $result;
        }

        public function destroyByPublicId(string $publicId, string $resourceType, string $deliveryType, bool $invalidate): array
        {
            $this->deleteCalls[] = compact('publicId', 'resourceType', 'deliveryType', 'invalidate');
            $result = array_shift($this->deletes);
            if ($result instanceof Throwable) {
                throw $result;
            }

            return $result;
        }

        public function findByPublicId(string $publicId, string $resourceType, string $deliveryType): ?array
        {
            $this->lookupCalls[] = compact('publicId', 'resourceType', 'deliveryType');
            $result = array_shift($this->lookups);
            if ($result instanceof Throwable) {
                throw $result;
            }
            if (is_callable($result)) {
                return $result($publicId, $resourceType, $deliveryType);
            }

            return $result;
        }

        public function countAuthenticatedImagesByPrefix(string $prefix): int
        {
            return 0;
        }
    };
}

it('uploads authenticated image and raw assets with server-owned public ids and allowlisted metadata', function (string $classification, string $resourceType) {
    $client = cloudinaryClientFake(uploads: [fn (string $bytes, array $options): array => [
        'asset_id' => 'immutable-asset',
        'public_id' => $options['public_id'],
        'resource_type' => $resourceType,
        'type' => 'authenticated',
        'format' => $classification === 'image' ? 'jpg' : 'pdf',
        'version' => 42,
        'bytes' => 7,
        'secure_url' => 'https://secret-provider-url.test/file',
        'signature' => 'must-not-persist',
    ]]);
    $store = new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 5 * 1024 * 1024);

    $stored = $store->store('content', 'evidence', $classification === 'image' ? 'jpg' : 'pdf', $classification, ['width' => 10]);

    expect($stored->driver)->toBe('cloudinary')
        ->and($stored->path)->toMatch('/^abotsari\/test\/evidence\/[0-9a-f-]{36}$/')
        ->and(Str::isUuid(basename($stored->path)))->toBeTrue()
        ->and($stored->metadata)->toBe([
            'width' => 10,
            'asset_id' => 'immutable-asset',
            'resource_type' => $resourceType,
            'delivery_type' => 'authenticated',
            'format' => $classification === 'image' ? 'jpg' : 'pdf',
            'version' => 42,
            'provider_bytes' => 7,
        ])
        ->and($client->uploadCalls)->toHaveCount(1)
        ->and($client->uploadCalls[0]['options'])->toMatchArray([
            'public_id' => $stored->path,
            'resource_type' => $resourceType,
            'type' => 'authenticated',
            'overwrite' => false,
            'unique_filename' => false,
            'use_filename' => false,
        ])
        ->and($client->uploadCalls[0]['options']['context']['abotsari_reconciliation_token'])->toBeString();
})->with([
    'image' => ['image', 'image'],
    'raw' => ['raw', 'raw'],
]);

it('retries retryable uploads deterministically but not terminal failures', function () {
    $retryable = new PrivateFileOperationException('provider_timeout', true);
    $terminal = new PrivateFileOperationException('provider_authentication_failed', false);
    $success = fn (string $bytes, array $options): array => ['asset_id' => 'asset', 'public_id' => $options['public_id'], 'resource_type' => 'raw', 'type' => 'authenticated', 'bytes' => 5];

    $retryClient = cloudinaryClientFake(uploads: [$retryable, $retryable, $success]);
    (new CloudinaryPrivateFileStore($retryClient, 'abotsari/test', 3, 1024))->store('bytes', 'evidence', 'pdf', 'raw');
    expect($retryClient->uploadCalls)->toHaveCount(3);

    $terminalClient = cloudinaryClientFake(uploads: [$terminal, $success]);
    expect(fn () => (new CloudinaryPrivateFileStore($terminalClient, 'abotsari/test', 3, 1024))->store('bytes', 'evidence', 'pdf', 'raw'))
        ->toThrow(PrivateFileOperationException::class, 'provider_authentication_failed');
    expect($terminalClient->uploadCalls)->toHaveCount(1);
});

it('downloads by immutable asset id into a bounded stream and handles missing assets', function () {
    $client = cloudinaryClientFake(downloads: ['private bytes']);
    $store = new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 1024);
    $stream = $store->readStream('cloudinary', 'abotsari/test/evidence/id', ['asset_id' => 'immutable']);

    expect(stream_get_contents($stream))->toBe('private bytes')
        ->and($client->downloadCalls)->toBe(['immutable']);
    fclose($stream);

    $missing = cloudinaryClientFake(downloads: [new PrivateFileOperationException('provider_object_missing', false)]);
    expect(fn () => (new CloudinaryPrivateFileStore($missing, 'abotsari/test', 3, 1024))->readStream('cloudinary', 'path', ['asset_id' => 'missing']))
        ->toThrow(PrivateFileOperationException::class, 'provider_object_missing');
});

it('keeps the configured byte bound as an upload limit without capping streamed reads', function () {
    $store = new CloudinaryPrivateFileStore(cloudinaryClientFake(downloads: [str_repeat('x', 11)]), 'abotsari/test', 3, 10);

    expect(fn () => $store->readStream('cloudinary', 'path', []))
        ->toThrow(PrivateFileOperationException::class, 'provider_locator_invalid');

    $stream = $store->readStream('cloudinary', 'path', ['asset_id' => 'asset']);
    expect(stream_get_contents($stream))->toBe(str_repeat('x', 11));
    fclose($stream);

    expect(fn () => $store->store(str_repeat('x', 11), 'evidence', 'pdf', 'raw'))
        ->toThrow(PrivateFileOperationException::class, 'private_file_too_large');
});

it('reconciles an ambiguously committed upload without overwriting it or persisting the token', function () {
    $ambiguous = new PrivateFileOperationException('provider_unavailable', true);
    $client = cloudinaryClientFake(
        uploads: [$ambiguous],
        lookups: [function (string $publicId, string $resourceType, string $deliveryType) use (&$client): array {
            $token = $client->uploadCalls[0]['options']['context']['abotsari_reconciliation_token'];

            return [
                'asset_id' => 'committed-asset',
                'public_id' => $publicId,
                'resource_type' => $resourceType,
                'type' => $deliveryType,
                'bytes' => 5,
                'context' => ['custom' => ['abotsari_reconciliation_token' => $token]],
            ];
        }],
    );

    $stored = (new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 1024))->store('bytes', 'evidence', 'pdf', 'raw');

    expect($stored->metadata)->not->toHaveKey('abotsari_reconciliation_token')
        ->and($stored->metadata['asset_id'])->toBe('committed-asset')
        ->and($client->uploadCalls)->toHaveCount(1)
        ->and($client->uploadCalls[0]['options']['overwrite'])->toBeFalse();
});

it('reconciles AlreadyExists distinctly and rejects a mismatched token without overwrite', function () {
    $alreadyExists = new PrivateFileOperationException('provider_asset_already_exists', false);
    $client = cloudinaryClientFake(uploads: [$alreadyExists], lookups: [[
        'asset_id' => 'foreign-asset',
        'public_id' => 'replaced-by-fake',
        'resource_type' => 'raw',
        'type' => 'authenticated',
        'bytes' => 5,
        'context' => ['custom' => ['abotsari_reconciliation_token' => 'another-operation']],
    ]]);

    expect(fn () => (new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 1024))->store('bytes', 'evidence', 'pdf', 'raw'))
        ->toThrow(PrivateFileOperationException::class, 'provider_reconciliation_mismatch');
    expect($client->uploadCalls)->toHaveCount(1)
        ->and($client->uploadCalls[0]['options']['overwrite'])->toBeFalse();
});

it('deletes once by asset id with invalidation and treats already missing as success', function () {
    $client = cloudinaryClientFake(deletes: [['result' => 'ok'], ['result' => 'not found']]);
    $store = new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 1024);

    expect($store->delete('cloudinary', 'public/id', ['asset_id' => 'asset', 'resource_type' => 'image', 'delivery_type' => 'authenticated']))->toBeTrue()
        ->and($store->delete('cloudinary', 'public/id', ['asset_id' => 'gone', 'resource_type' => 'image', 'delivery_type' => 'authenticated']))->toBeTrue()
        ->and($client->deleteCalls)->toBe([
            ['assetId' => 'asset', 'invalidate' => true],
            ['assetId' => 'gone', 'invalidate' => true],
        ]);
});

it('falls back to the recorded public id and resource type for legacy cloudinary metadata', function () {
    $client = cloudinaryClientFake(deletes: [['result' => 'ok']]);
    $store = new CloudinaryPrivateFileStore($client, 'abotsari/test', 3, 1024);

    expect($store->delete('cloudinary', 'abotsari/test/legacy.pdf', ['resource_type' => 'raw', 'delivery_type' => 'authenticated']))->toBeTrue()
        ->and($client->deleteCalls)->toBe([[
            'publicId' => 'abotsari/test/legacy.pdf',
            'resourceType' => 'raw',
            'deliveryType' => 'authenticated',
            'invalidate' => true,
        ]]);
});
