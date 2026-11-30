<?php

namespace App\Support;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Models\PrivateFile;
use App\Services\Files\PrivateDocumentStorage;
use App\Services\Files\PrivateImageStorage;
use Closure;
use Illuminate\Http\UploadedFile;
use Throwable;

/**
 * The image() and document() factories perform provider I/O immediately.
 * Create staged uploads only after checking for a completed idempotency replay.
 */
final class StagedPrivateUpload
{
    /**
     * @param  array{driver: string, path: string, mime_type: string, size_bytes: int, checksum_sha256: string, metadata: array<string, mixed>}  $stored
     * @param  Closure(string, string, array<string, mixed>): bool  $delete
     */
    private function __construct(
        private readonly UploadedFile $upload,
        private readonly array $stored,
        private readonly Closure $delete,
    ) {}

    public static function image(PrivateImageStorage $storage, UploadedFile $upload, string $directory): self
    {
        return new self(
            $upload,
            $storage->store($upload, $directory),
            fn (string $path, string $driver, array $metadata): bool => $storage->delete($path, $driver, $metadata),
        );
    }

    public static function document(PrivateDocumentStorage $storage, UploadedFile $upload): self
    {
        return new self(
            $upload,
            $storage->store($upload),
            fn (string $path, string $driver, array $metadata): bool => $storage->delete($path, $driver, $metadata),
        );
    }

    public function persist(?int $uploadedByUserId): PrivateFile
    {
        return PrivateFile::query()->create([
            'uploaded_by_user_id' => $uploadedByUserId,
            'disk' => $this->stored['driver'],
            'path' => $this->stored['path'],
            'original_name' => $this->upload->getClientOriginalName(),
            'mime_type' => $this->stored['mime_type'],
            'size_bytes' => $this->stored['size_bytes'],
            'checksum_sha256' => $this->stored['checksum_sha256'],
            'metadata' => $this->stored['metadata'],
        ]);
    }

    /**
     * Delete a replayed or rolled-back staged object only when no committed row references it.
     */
    public function cleanupIfUnreferenced(): void
    {
        if (PrivateFile::query()->where('disk', $this->stored['driver'])->where('path', $this->stored['path'])->exists()) {
            return;
        }

        try {
            $deleted = ($this->delete)($this->stored['path'], $this->stored['driver'], $this->stored['metadata']);
        } catch (Throwable) {
            $deleted = false;
        }
        if (! $deleted) {
            app(QueuePrivateFileCleanup::class)->record(
                $this->stored['driver'],
                $this->stored['path'],
                self::class,
                null,
                $this->stored['metadata'],
            );
        }
    }

    /** @return array{driver: string, path: string, metadata: array<string, mixed>} */
    public function locator(): array
    {
        return [
            'driver' => $this->stored['driver'],
            'path' => $this->stored['path'],
            'metadata' => $this->stored['metadata'],
        ];
    }
}
