<?php

namespace App\Services\Files;

use App\Contracts\CloudinaryClient;
use App\Contracts\PrivateFileStore;
use App\Exceptions\PrivateFileOperationException;
use App\Support\StoredPrivateFile;
use Cloudinary\Cloudinary;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

final class CloudinaryPrivateFileStore implements PrivateFileStore
{
    public function __construct(
        private CloudinaryClient $client,
        private string $folder,
        private int $attempts = 3,
        private int $maximumBytes = 5 * 1024 * 1024,
    ) {
        $this->folder = $folder;
        if ($attempts < 1 || $attempts > 3 || $maximumBytes < 1) {
            throw new InvalidArgumentException('Cloudinary private-file bounds are invalid.');
        }
    }

    public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
    {
        if (! in_array($classification, ['image', 'raw'], true)) {
            throw new InvalidArgumentException('Private file classification is unsupported.');
        }
        if (strlen($bytes) > $this->maximumBytes) {
            throw new PrivateFileOperationException('private_file_too_large', false);
        }
        if (trim($this->folder) === '') {
            throw new PrivateFileOperationException('provider_configuration_invalid', false);
        }
        $folder = $this->normalizePath($this->folder, 'Cloudinary folder');
        $directory = $this->normalizePath($directory, 'Private file directory');
        $resourceType = $classification === 'image' ? 'image' : 'raw';
        $publicId = $folder.'/'.$directory.'/'.Str::uuid();
        $reconciliationToken = Str::random(64);
        $options = [
            'public_id' => $publicId,
            'resource_type' => $resourceType,
            'type' => 'authenticated',
            'overwrite' => false,
            'unique_filename' => false,
            'use_filename' => false,
            'context' => ['abotsari_reconciliation_token' => $reconciliationToken],
        ];
        $response = $this->uploadWithReconciliation(
            $bytes,
            $options,
            $publicId,
            $resourceType,
            $reconciliationToken,
        );
        $providerMetadata = $this->metadata($response, $publicId, $resourceType, strlen($bytes));

        return new StoredPrivateFile('cloudinary', $publicId, array_merge($metadata, $providerMetadata));
    }

    public function exists(string $driver, string $path, array $metadata = []): bool
    {
        if ($driver !== 'cloudinary') {
            return false;
        }
        try {
            $stream = $this->readStream($driver, $path, $metadata);
            $exists = is_resource($stream);
            if ($exists) {
                fclose($stream);
            }

            return $exists;
        } catch (PrivateFileOperationException $exception) {
            if ($exception->isMissing()) {
                return false;
            }

            throw $exception;
        }
    }

    public function readStream(string $driver, string $path, array $metadata = []): mixed
    {
        if ($driver !== 'cloudinary') {
            return false;
        }
        $assetId = $metadata['asset_id'] ?? null;
        if (! is_string($assetId) || trim($assetId) === '') {
            throw new PrivateFileOperationException('provider_locator_invalid', false);
        }

        return $this->retry(function () use ($assetId) {
            $source = $this->client->download($assetId);
            if (! is_resource($source)) {
                throw new PrivateFileOperationException('provider_response_malformed', false);
            }
            $target = fopen('php://temp/maxmemory:2097152', 'w+b');
            if (! is_resource($target)) {
                fclose($source);
                throw new PrivateFileOperationException('private_stream_unavailable', true);
            }
            try {
                while (! feof($source)) {
                    $chunk = fread($source, 8192);
                    if ($chunk === false) {
                        throw new PrivateFileOperationException('provider_stream_failed', true);
                    }
                    if ($chunk !== '' && fwrite($target, $chunk) !== strlen($chunk)) {
                        throw new PrivateFileOperationException('private_stream_unavailable', true);
                    }
                }
                rewind($target);

                return $target;
            } catch (Throwable $exception) {
                fclose($target);
                throw $exception;
            } finally {
                fclose($source);
            }
        });
    }

    public function delete(string $driver, string $path, array $metadata = []): bool
    {
        if ($driver !== 'cloudinary') {
            return false;
        }
        $assetId = $metadata['asset_id'] ?? null;
        if (is_string($assetId) && trim($assetId) !== '') {
            $response = $this->client->destroyByAssetId($assetId, true);
        } else {
            $resourceType = $metadata['resource_type'] ?? null;
            $deliveryType = $metadata['delivery_type'] ?? null;
            if (! in_array($resourceType, ['image', 'raw'], true) || $deliveryType !== 'authenticated') {
                throw new PrivateFileOperationException('provider_locator_invalid', false);
            }
            $response = $this->client->destroyByPublicId($path, $resourceType, $deliveryType, true);
        }
        $result = $response['result'] ?? null;
        if (! is_string($result)) {
            throw new PrivateFileOperationException('provider_response_malformed', false);
        }

        return in_array(strtolower($result), ['ok', 'not found'], true);
    }

    public function readiness(?string $driver = null): array
    {
        if (($driver ?? 'cloudinary') !== 'cloudinary') {
            return ['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_not_registered'];
        }
        try {
            $folderValid = $this->normalizePath($this->folder, 'Cloudinary folder') === $this->folder;
        } catch (InvalidArgumentException) {
            $folderValid = false;
        }
        $connectTimeout = config('private-files.cloudinary.connect_timeout');
        $requestTimeout = config('private-files.cloudinary.request_timeout');
        $configured = filled(config('private-files.cloudinary.cloud_name'))
            && filled(config('private-files.cloudinary.api_key'))
            && filled(config('private-files.cloudinary.api_secret'))
            && $folderValid
            && is_int($connectTimeout) && $connectTimeout >= 1 && $connectTimeout <= 30
            && is_int($requestTimeout) && $requestTimeout >= 1 && $requestTimeout <= 30
            && class_exists(Cloudinary::class);

        return $configured
            ? ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'configured']
            : ['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'configuration_invalid'];
    }

    public function supports(string $driver): bool
    {
        return $driver === 'cloudinary';
    }

    /** @return array<string, mixed> */
    private function metadata(array $response, string $publicId, string $resourceType, int $expectedBytes): array
    {
        if (($response['public_id'] ?? null) !== $publicId
            || ($response['resource_type'] ?? null) !== $resourceType
            || ($response['type'] ?? null) !== 'authenticated'
            || ! is_string($response['asset_id'] ?? null)
            || trim($response['asset_id']) === ''
            || ! is_numeric($response['bytes'] ?? null)
            || (int) $response['bytes'] !== $expectedBytes) {
            throw new PrivateFileOperationException('provider_response_malformed', false);
        }
        $metadata = [
            'asset_id' => $response['asset_id'],
            'resource_type' => $response['resource_type'],
            'delivery_type' => $response['type'],
        ];
        if (is_string($response['format'] ?? null) && $response['format'] !== '') {
            $metadata['format'] = $response['format'];
        }
        if (is_int($response['version'] ?? null) || (is_string($response['version'] ?? null) && ctype_digit($response['version']))) {
            $metadata['version'] = (int) $response['version'];
        }
        $metadata['provider_bytes'] = (int) $response['bytes'];

        return $metadata;
    }

    /** @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    private function uploadWithReconciliation(
        string $bytes,
        array $options,
        string $publicId,
        string $resourceType,
        string $reconciliationToken,
    ): array {
        $lastException = null;

        for ($attempt = 1; $attempt <= $this->attempts; $attempt++) {
            try {
                return $this->client->upload($bytes, $options);
            } catch (PrivateFileOperationException $exception) {
                $ambiguous = $exception->retryable || $exception->reasonCode === 'provider_asset_already_exists';
                if (! $ambiguous) {
                    throw $exception;
                }
                $lastException = $exception;
            } catch (Throwable) {
                $lastException = new PrivateFileOperationException('provider_unavailable', true);
            }

            try {
                $existing = $this->client->findByPublicId($publicId, $resourceType, 'authenticated');
            } catch (PrivateFileOperationException $exception) {
                $lastException = $exception;
                $existing = null;
            } catch (Throwable) {
                $lastException = new PrivateFileOperationException('provider_unavailable', true);
                $existing = null;
            }

            if (is_array($existing)) {
                if ($this->matchesReconciliation($existing, $publicId, $resourceType, strlen($bytes), $reconciliationToken)) {
                    return $existing;
                }

                throw new PrivateFileOperationException('provider_reconciliation_mismatch', false);
            }

            if ($attempt === $this->attempts) {
                throw $lastException ?? new PrivateFileOperationException('provider_unavailable', true);
            }
        }

        throw $lastException ?? new PrivateFileOperationException('provider_unavailable', true);
    }

    /** @param array<string, mixed> $asset */
    private function matchesReconciliation(array $asset, string $publicId, string $resourceType, int $bytes, string $token): bool
    {
        $context = $asset['context']['custom'] ?? $asset['context'] ?? [];

        return ($asset['public_id'] ?? null) === $publicId
            && ($asset['resource_type'] ?? null) === $resourceType
            && ($asset['type'] ?? null) === 'authenticated'
            && is_numeric($asset['bytes'] ?? null)
            && (int) $asset['bytes'] === $bytes
            && is_array($context)
            && ($context['abotsari_reconciliation_token'] ?? null) === $token;
    }

    private function retry(callable $operation): mixed
    {
        for ($attempt = 1; $attempt <= $this->attempts; $attempt++) {
            try {
                return $operation();
            } catch (PrivateFileOperationException $exception) {
                if (! $exception->retryable || $attempt === $this->attempts) {
                    throw $exception;
                }
            } catch (Throwable) {
                $exception = new PrivateFileOperationException('provider_unavailable', true);
                if ($attempt === $this->attempts) {
                    throw $exception;
                }
            }
        }

        throw new PrivateFileOperationException('provider_unavailable', true);
    }

    private function normalizePath(string $path, string $label): string
    {
        $absolute = str_starts_with($path, '/') || str_starts_with($path, '\\') || preg_match('/^[A-Za-z]:/', $path) === 1;
        $path = trim(str_replace('\\', '/', $path), '/');
        if ($path === ''
            || $absolute
            || preg_match('/[\x00-\x1F\x7F]/', $path) === 1
            || collect(explode('/', $path))->contains(fn (string $segment): bool => $segment === '' || $segment === '.' || $segment === '..')) {
            throw new InvalidArgumentException($label.' is invalid.');
        }

        return $path;
    }
}
