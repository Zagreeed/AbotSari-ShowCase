<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OperationalHeartbeat extends Model
{
    protected $primaryKey = 'name';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['name', 'last_seen_at', 'metadata'];

    protected function casts(): array
    {
        return ['last_seen_at' => 'datetime', 'metadata' => 'array'];
    }
}
