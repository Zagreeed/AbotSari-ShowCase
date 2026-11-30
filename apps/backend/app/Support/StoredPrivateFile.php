<?php

namespace App\Support;

final readonly class StoredPrivateFile
{
    /** @param array<string, mixed> $metadata */
    public function __construct(
        public string $driver,
        public string $path,
        public array $metadata = [],
    ) {}
}
