<?php

namespace App\Services\Files;

use App\Contracts\PrivateFileStore;
use App\Enums\PrivateFileDriver;
use App\Support\StoredPrivateFile;
use InvalidArgumentException;

final class PrivateFileStoreManager implements PrivateFileStore
{
    /** @param array<string, PrivateFileStore> $stores */
    public function __construct(private array $stores) {}

    public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
    {
        if (! in_array($classification, ['image', 'raw'], true)) {
            throw new InvalidArgumentException('Private file classification is unsupported.');
        }
        $driver = (string) config('private-files.driver', PrivateFileDriver::Local->value);

        return $this->storeFor($driver)->store($bytes, $directory, $extension, $classification, $metadata);
    }

    public function exists(string $driver, string $path, array $metadata = []): bool
    {
        return $this->storeFor($driver)->exists($driver, $path, $metadata);
    }

    public function readStream(string $driver, string $path, array $metadata = []): mixed
    {
        return $this->storeFor($driver)->readStream($driver, $path, $metadata);
    }

    public function delete(string $driver, string $path, array $metadata = []): bool
    {
        return $this->storeFor($driver)->delete($driver, $path, $metadata);
    }

    public function readiness(?string $driver = null): array
    {
        $selected = $driver ?? (string) config('private-files.driver', PrivateFileDriver::Local->value);
        if (! $this->supports($selected)) {
            return ['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_not_registered'];
        }

        return $this->stores[$selected]->readiness($selected);
    }

    public function supports(string $driver): bool
    {
        return PrivateFileDriver::tryFrom($driver) !== null && isset($this->stores[$driver]);
    }

    private function storeFor(string $driver): PrivateFileStore
    {
        if (! $this->supports($driver)) {
            throw new InvalidArgumentException('Private file adapter is not registered.');
        }

        return $this->stores[$driver];
    }
}
