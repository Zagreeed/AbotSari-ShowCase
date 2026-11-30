<?php

namespace App\Services\Files;

use App\Contracts\PrivateFileStore;
use App\Exceptions\PrivateFileOperationException;
use App\Models\PrivateFile;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class PrivateFileResponse
{
    public function __construct(private PrivateFileStore $files) {}

    public function inline(PrivateFile $file): StreamedResponse
    {
        $stream = $this->open($file);

        return response()->streamDownload(function () use ($file, $stream): void {
            try {
                if (fpassthru($stream) === false) {
                    Log::error('private_file.stream_failed', [
                        'private_file_id' => $file->getKey(),
                        'reason_code' => 'stream_output_failed',
                    ]);
                }
            } finally {
                fclose($stream);
            }
        }, $file->original_name, ['Content-Type' => $file->mime_type, 'Cache-Control' => 'private, no-store'], 'inline');
    }

    /**
     * A small JPEG of an image file for previews, made on the fly and never stored. Falls back to
     * the original when the image can't be decoded.
     */
    public function thumbnail(PrivateFile $file, int $width = 320): StreamedResponse
    {
        $stream = $this->open($file);
        $bytes = stream_get_contents($stream);
        fclose($stream);
        $image = is_string($bytes) ? @imagecreatefromstring($bytes) : false;
        if ($image === false) {
            return $this->inline($file);
        }
        $small = imagescale($image, min($width, imagesx($image)));
        imagedestroy($image);

        return response()->streamDownload(function () use ($small): void {
            imagejpeg($small, null, 75);
            imagedestroy($small);
        }, 'thumbnail.jpg', ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store'], 'inline');
    }

    /** @return resource */
    private function open(PrivateFile $file): mixed
    {
        try {
            $stream = $this->files->readStream($file->disk, $file->path, $file->metadata ?? []);
        } catch (PrivateFileOperationException $exception) {
            abort_if($exception->isMissing(), 404);
            throw $exception;
        }
        abort_unless(is_resource($stream), 404);

        return $stream;
    }
}
