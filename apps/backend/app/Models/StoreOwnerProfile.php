<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class StoreOwnerProfile extends Model
{
    use HasFactory;

    protected $fillable = ['user_id'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function stores(): HasMany
    {
        return $this->hasMany(Store::class);
    }

    public function currentStore(): HasOne
    {
        return $this->hasOne(Store::class)->latestOfMany();
    }

    public function receivedParcels(): HasMany
    {
        return $this->hasMany(Parcel::class, 'received_by_store_owner_profile_id');
    }

    public function releasedParcels(): HasMany
    {
        return $this->hasMany(Parcel::class, 'released_by_store_owner_profile_id');
    }

    public function claimVerifications(): HasMany
    {
        return $this->hasMany(ClaimVerification::class, 'verified_by_store_owner_profile_id');
    }
}
