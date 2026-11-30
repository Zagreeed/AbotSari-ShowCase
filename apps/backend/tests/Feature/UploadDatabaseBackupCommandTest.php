<?php

use App\Contracts\PrivateFileStore;
use App\Exceptions\PrivateFileOperationException;
use App\Support\StoredPrivateFile;

// deploy/aws/backup.sh relies on a non-zero exit to raise its phone alert.
function backupFile(string $name, string $bytes): string
{
    $path = sys_get_temp_dir().DIRECTORY_SEPARATOR.$name;
    file_put_contents($path, $bytes);

    return $path;
}

it('uploads the dump as a private raw file under backups/database', function () {
    $path = backupFile('abotsari-20261120-030000.sql.gz', 'dump-bytes');
    $store = Mockery::mock(PrivateFileStore::class);
    $store->shouldReceive('store')->once()
        ->with('dump-bytes', 'backups/database', 'gz', 'raw', ['original_name' => 'abotsari-20261120-030000.sql.gz'])
        ->andReturn(new StoredPrivateFile('cloudinary', 'abotsari/production/backups/database/x'));
    app()->instance(PrivateFileStore::class, $store);

    $this->artisan('backup:upload', ['file' => $path])->assertSuccessful();
});

it('refuses missing, empty or non-backup files without uploading', function (string $name, ?string $bytes) {
    $path = $bytes === null ? sys_get_temp_dir().DIRECTORY_SEPARATOR.$name : backupFile($name, $bytes);
    $store = Mockery::mock(PrivateFileStore::class);
    $store->shouldNotReceive('store');
    app()->instance(PrivateFileStore::class, $store);

    $this->artisan('backup:upload', ['file' => $path])->assertFailed();
})->with([
    'missing' => ['abotsari-missing.sql.gz', null],
    'empty' => ['abotsari-empty.sql.gz', ''],
    'not a dump' => ['notes.txt', 'hello'],
]);

it('fails loudly when the store rejects the file (over the 5 MB cap)', function () {
    $path = backupFile('abotsari-big.sql.gz', 'dump-bytes');
    $store = Mockery::mock(PrivateFileStore::class);
    $store->shouldReceive('store')->andThrow(new PrivateFileOperationException('private_file_too_large', false));
    app()->instance(PrivateFileStore::class, $store);

    expect(fn () => $this->artisan('backup:upload', ['file' => $path])->run())
        ->toThrow(PrivateFileOperationException::class);
});
