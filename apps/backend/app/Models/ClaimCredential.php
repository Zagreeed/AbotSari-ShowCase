<?php

namespace App\Models;

use App\Enums\ClaimCredentialStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ClaimCredential extends Model
{
    use HasFactory;

    protected $fillable = ['parcel_id', 'token_hash', 'encrypted_payload', 'generation', 'status', 'generated_at', 'expires_at', 'used_at', 'invalidated_at', 'invalidation_reason'];

    protected $hidden = ['token_hash', 'encrypted_payload'];

    protected function casts(): array
    {
        return ['encrypted_payload' => 'encrypted', 'status' => ClaimCredentialStatus::class, 'generated_at' => 'datetime', 'expires_at' => 'datetime', 'used_at' => 'datetime', 'invalidated_at' => 'datetime'];
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function verifications(): HasMany
    {
        return $this->hasMany(ClaimVerification::class);
    }
}
