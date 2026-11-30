<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class PrivateFileMigrationRun extends Model
{
    use HasUuids;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['source_driver', 'target_driver', 'status', 'selection', 'totals', 'staged_at', 'cutover_completed_at', 'rollback_completed_at'];

    protected function casts(): array
    {
        return [
            'selection' => 'array',
            'totals' => 'array',
            'staged_at' => 'datetime',
            'cutover_completed_at' => 'datetime',
            'rollback_completed_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(PrivateFileMigrationItem::class, 'run_id');
    }
}
