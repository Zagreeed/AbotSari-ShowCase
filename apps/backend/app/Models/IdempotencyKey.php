<?php

namespace App\Models;

use App\Enums\IdempotencyStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IdempotencyKey extends Model
{
    use HasFactory;

    protected $fillable = ['user_id', 'scope', 'key', 'request_hash', 'status', 'response_code', 'response_body', 'locked_until', 'expires_at'];

    protected $hidden = ['request_hash', 'response_body'];

    protected function casts(): array
    {
        return ['status' => IdempotencyStatus::class, 'response_body' => 'encrypted', 'locked_until' => 'datetime', 'expires_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
