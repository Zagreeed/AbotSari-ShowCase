<?php

namespace App\Models;

use App\Enums\BookingCredentialStatus;
use Database\Factories\BookingCredentialFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingCredential extends Model
{
    /** @use HasFactory<BookingCredentialFactory> */
    use HasFactory;

    protected $fillable = ['booking_id', 'token_hash', 'encrypted_payload', 'generation', 'status', 'generated_at', 'expires_at', 'used_at', 'invalidated_at', 'invalidation_reason'];

    protected $hidden = ['token_hash', 'encrypted_payload'];

    protected function casts(): array
    {
        return ['encrypted_payload' => 'encrypted', 'generation' => 'integer', 'status' => BookingCredentialStatus::class, 'generated_at' => 'datetime', 'expires_at' => 'datetime', 'used_at' => 'datetime', 'invalidated_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
