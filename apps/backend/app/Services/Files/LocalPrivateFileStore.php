<?php

namespace App\Services\Files;

use App\Contracts\PrivateFileStore;
use App\Support\StoredPrivateFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

final class LocalPrivateFileStore implements PrivateFileStore
{
    public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
    {
        $path = trim($directory, '/').'/'.Str::uuid().'.'.ltrim($extension, '.');
        if (! Storage::disk('local')->put($path, $bytes)) {
            throw new RuntimeException('The private file could not be stored.');
        }

        return new StoredPrivateFile('local', $path, $metadata);
    }

    public function exists(string $driver, string $path, array $metadata = []): bool
    {
        return $driver === 'local' && Storage::disk('local')->exists($path);
    }

    public function readStream(string $driver, string $path, array $metadata = []): mixed
    {
        return $driver === 'local' ? Storage::disk('local')->readStream($path) : false;
    }

    public function delete(string $driver, string $path, array $metadata = []): bool
    {
        if ($driver !== 'local') {
            return false;
        }

        return Storage::disk('local')->delete($path);
    }

    public function readiness(?string $driver = null): array
    {
        if (($driver ?? 'local') !== 'local') {
            return ['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_not_registered'];
        }

        $probe = null;
        $available = false;

        try {
            $probe = $this->store('readiness-probe', 'readiness', 'tmp', 'raw', ['probe' => true]);
            $available = $this->exists($probe->driver, $probe->path, $probe->metadata);
        } catch (Throwable) {
            // The sanitized readiness result below intentionally hides adapter details.
        }

        if ($probe !== null) {
            try {
                $available = $this->delete($probe->driver, $probe->path, $probe->metadata) && $available;
            } catch (Throwable) {
                $available = false;
            }
        }

        return $available
            ? ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'configured']
            : ['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_unavailable'];
    }

    public function supports(string $driver): bool
    {
        return $driver === 'local';
    }
}
