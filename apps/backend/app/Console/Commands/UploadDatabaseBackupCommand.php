<?php

namespace App\Console\Commands;

use App\Contracts\PrivateFileStore;
use Illuminate\Console\Command;

/**
 * Copies tonight's database dump off the server (deploy/aws/backup.sh). In production the private
 * file store is Cloudinary (authenticated raw files), so the copy survives losing the server.
 * Files over the store's 5 MB cap fail loudly, and backup.sh turns that into a phone alert.
 */
class UploadDatabaseBackupCommand extends Command
{
    protected $signature = 'backup:upload {file : Path to a gzipped database dump}';

    protected $description = 'Copy a database backup to private file storage (Cloudinary in production)';

    public function handle(PrivateFileStore $files): int
    {
        $path = (string) $this->argument('file');
        if (! str_ends_with($path, '.sql.gz') || ! is_file($path) || ! is_readable($path)) {
            $this->error("Not a readable .sql.gz backup: {$path}");

            return self::FAILURE;
        }
        $bytes = (string) file_get_contents($path);
        if ($bytes === '') {
            $this->error("Backup is empty: {$path}");

            return self::FAILURE;
        }

        $stored = $files->store($bytes, 'backups/database', 'gz', 'raw', ['original_name' => basename($path)]);
        $this->info(sprintf('Uploaded %s (%d KB) to %s:%s', basename($path), intdiv(strlen($bytes), 1024), $stored->driver, $stored->path));

        return self::SUCCESS;
    }
}
