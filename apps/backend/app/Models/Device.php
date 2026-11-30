<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Laravel\Sanctum\PersonalAccessToken;

class Device extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['user_id', 'personal_access_token_id', 'platform', 'push_token', 'push_token_hash', 'label', 'last_seen_at', 'revoked_at'];

    protected $hidden = ['push_token', 'push_token_hash'];

    protected function casts(): array
    {
        return ['push_token' => 'encrypted', 'last_seen_at' => 'datetime', 'revoked_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function deliveries(): HasMany
    {
        return $this->hasMany(NotificationDelivery::class);
    }

    public function accessToken(): BelongsTo
    {
        return $this->belongsTo(PersonalAccessToken::class, 'personal_access_token_id');
    }
}
