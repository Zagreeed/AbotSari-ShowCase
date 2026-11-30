<?php

namespace App\Services\Files;

use App\Contracts\PrivateFileStore;
use Illuminate\Http\UploadedFile;
use RuntimeException;

final class PrivateDocumentStorage
{
    public function __construct(private PrivateImageStorage $images, private PrivateFileStore $files) {}

    /** @return array{driver: string, path: string, mime_type: string, size_bytes: int, checksum_sha256: string, metadata: array<string, mixed>} */
    public function store(UploadedFile $file): array
    {
        $mime = (string) $file->getMimeType();
        if ($mime !== 'application/pdf') {
            $stored = $this->images->store($file, 'store-applications');

            return [
                'driver' => $stored['driver'],
                'path' => $stored['path'],
                'mime_type' => $stored['mime_type'],
                'size_bytes' => $stored['size_bytes'],
                'checksum_sha256' => $stored['checksum_sha256'],
                'metadata' => $stored['metadata'],
            ];
        }

        $bytes = file_get_contents($file->getRealPath());
        if (! is_string($bytes) || ! str_starts_with($bytes, '%PDF-')) {
            throw new RuntimeException('The uploaded PDF could not be processed.');
        }
        if (strlen($bytes) > 5 * 1024 * 1024) {
            throw new RuntimeException('The uploaded PDF exceeds the private-file size limit.');
        }
        $metadata = ['metadata_stripped' => false];
        $stored = $this->files->store($bytes, 'store-applications', 'pdf', 'raw', $metadata);

        return [
            'driver' => $stored->driver,
            'path' => $stored->path,
            'mime_type' => 'application/pdf',
            'size_bytes' => strlen($bytes),
            'checksum_sha256' => hash('sha256', $bytes),
            'metadata' => array_merge($metadata, $stored->metadata),
        ];
    }

    /** @param array<string, mixed> $metadata */
    public function delete(string $path, ?string $driver = null, array $metadata = []): bool
    {
        return $this->files->delete($driver ?? (string) config('private-files.driver', 'local'), $path, $metadata);
    }
}
