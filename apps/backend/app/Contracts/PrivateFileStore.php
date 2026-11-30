<?php

namespace App\Contracts;

use App\Support\StoredPrivateFile;

interface PrivateFileStore
{
    /** @param array<string, mixed> $metadata */
    public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile;

    /** @param array<string, mixed> $metadata */
    public function exists(string $driver, string $path, array $metadata = []): bool;

    /** @param array<string, mixed> $metadata
     * @return resource|false
     */
    public function readStream(string $driver, string $path, array $metadata = []): mixed;

    /** @param array<string, mixed> $metadata */
    public function delete(string $driver, string $path, array $metadata = []): bool;

    /** @return array{component: string, status: string, reason_code: string} */
    public function readiness(?string $driver = null): array;

    public function supports(string $driver): bool;
}
