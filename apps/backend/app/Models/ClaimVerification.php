<?php

namespace App\Models;

use App\Enums\ClaimVerificationResult;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClaimVerification extends Model
{
    use HasFactory;

    protected $fillable = ['claim_credential_id', 'parcel_id', 'store_id', 'verified_by_store_owner_profile_id', 'device_id', 'request_id', 'result', 'failure_reason', 'verified_at', 'expires_at', 'completed_at'];

    protected function casts(): array
    {
        return ['result' => ClaimVerificationResult::class, 'verified_at' => 'datetime', 'expires_at' => 'datetime', 'completed_at' => 'datetime'];
    }

    public function credential(): BelongsTo
    {
        return $this->belongsTo(ClaimCredential::class, 'claim_credential_id');
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(StoreOwnerProfile::class, 'verified_by_store_owner_profile_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }
}
