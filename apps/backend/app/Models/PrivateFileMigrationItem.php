<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class PrivateFileMigrationItem extends Model
{
    protected $fillable = [
        'run_id', 'private_file_id', 'source_locator', 'source_metadata', 'target_locator', 'target_metadata',
        'expected_size', 'expected_checksum', 'observed_size', 'observed_checksum', 'status', 'attempts',
        'error_code', 'verified_at', 'cutover_at', 'rollback_at',
    ];

    protected function casts(): array
    {
        return [
            'source_locator' => 'array',
            'source_metadata' => 'array',
            'target_locator' => 'array',
            'target_metadata' => 'array',
            'verified_at' => 'datetime',
            'cutover_at' => 'datetime',
            'rollback_at' => 'datetime',
        ];
    }

    public function run(): BelongsTo
    {
        return $this->belongsTo(PrivateFileMigrationRun::class, 'run_id');
    }

    public function privateFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class);
    }
}
