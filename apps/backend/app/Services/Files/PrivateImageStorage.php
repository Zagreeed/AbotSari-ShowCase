<?php

namespace App\Services\Files;

use App\Contracts\PrivateFileStore;
use App\Exceptions\BusinessRuleException;
use Illuminate\Http\UploadedFile;
use RuntimeException;

final class PrivateImageStorage
{
    private const MAX_PIXELS = 40_000_000;

    public function __construct(private PrivateFileStore $files) {}

    /** @return array{driver: string, path: string, mime_type: string, size_bytes: int, checksum_sha256: string, width: int, height: int, metadata: array<string, mixed>} */
    public function store(UploadedFile $file, string $directory): array
    {
        $mime = (string) $file->getMimeType();
        // GD needs about 4 bytes a pixel to decode: a 50 MP photo would exhaust memory and answer 500.
        $size = @getimagesize($file->getRealPath());
        if ($size && $size[0] * $size[1] > self::MAX_PIXELS) {
            throw new BusinessRuleException('PRIVATE_IMAGE_TOO_LARGE', 'This photo is too large. Take it at a lower resolution and try again.', 422);
        }
        $image = @imagecreatefromstring((string) file_get_contents($file->getRealPath()));
        if (! $image) {
            throw new RuntimeException('The uploaded image could not be processed.');
        }

        ob_start();
        $encoded = match ($mime) {
            'image/jpeg' => imagejpeg($image, null, 90),
            'image/png' => imagepng($image, null, 6),
            'image/webp' => imagewebp($image, null, 90),
            default => false,
        };
        $bytes = ob_get_clean();
        $width = imagesx($image);
        $height = imagesy($image);
        imagedestroy($image);
        if (! $encoded || ! is_string($bytes)) {
            throw new RuntimeException('The uploaded image could not be sanitized.');
        }
        if (strlen($bytes) > 5 * 1024 * 1024) {
            throw new RuntimeException('The sanitized image exceeds the private-file size limit.');
        }

        $extension = match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => throw new RuntimeException('Unsupported image type.'),
        };
        $providerMetadata = ['width' => $width, 'height' => $height, 'metadata_stripped' => true];
        $stored = $this->files->store($bytes, $directory, $extension, 'image', $providerMetadata);

        return [
            'driver' => $stored->driver,
            'path' => $stored->path,
            'mime_type' => $mime,
            'size_bytes' => strlen($bytes),
            'checksum_sha256' => hash('sha256', $bytes),
            'width' => $width,
            'height' => $height,
            'metadata' => array_merge($providerMetadata, $stored->metadata),
        ];
    }

    /** @param array<string, mixed> $metadata */
    public function delete(string $path, ?string $driver = null, array $metadata = []): bool
    {
        return $this->files->delete($driver ?? (string) config('private-files.driver', 'local'), $path, $metadata);
    }
}
