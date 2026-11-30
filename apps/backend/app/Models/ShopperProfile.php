<?php

namespace App\Models;

use App\Enums\DeferredCodStatus;
use App\Exceptions\BusinessRuleException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ShopperProfile extends Model
{
    use HasFactory;

    protected $fillable = ['user_id', 'default_address'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function ratings(): HasMany
    {
        return $this->hasMany(Rating::class);
    }

    public function hasUnresolvedDeferredCodDefault(): bool
    {
        return DeferredCodRecord::query()
            ->where('status', DeferredCodStatus::Defaulted)
            ->whereHas('parcel.booking', fn ($query) => $query->where('shopper_profile_id', $this->id))
            ->exists();
    }

    public function ensureDeferredCodEligible(): void
    {
        if ($this->hasUnresolvedDeferredCodDefault()) {
            throw new BusinessRuleException('DEFERRED_COD_UNRESOLVED_DEFAULT', 'Settle your outstanding Deferred COD default before requesting another advance.', 409);
        }
    }
}
