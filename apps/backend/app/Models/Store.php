<?php

namespace App\Models;

use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Services\Geo\PsgcLocator;
use App\Services\StoreCreditBalanceService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Store extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['store_owner_profile_id', 'name', 'address', 'barangay', 'city', 'latitude', 'longitude', 'description', 'application_status', 'listing_status', 'reviewed_by_administrator_profile_id', 'review_reason', 'submitted_at', 'reviewed_at', 'setup_completed_at'];

    /** Every write that moves the pin re-places the store in its region, province, city and barangay, whichever code path saved it. */
    protected static function booted(): void
    {
        static::saving(function (Store $store): void {
            if ($store->isDirty(['latitude', 'longitude']) && $store->latitude !== null && $store->longitude !== null) {
                $store->forceFill(app(PsgcLocator::class)->place((float) $store->latitude, (float) $store->longitude));
            }
        });
    }

    /** Stores the network has accepted, listed or not. */
    public function scopeApproved(Builder $query): void
    {
        $query->where('stores.application_status', StoreApplicationStatus::Approved->value);
    }

    /** Approved stores shoppers can currently find. */
    public function scopeListed(Builder $query): void
    {
        $query->approved()->where('stores.listing_status', StoreListingStatus::Active->value);
    }

    /** Listed stores with 90% or more of their parcel space held or reserved. */
    public function scopeNearFull(Builder $query): void
    {
        $query->listed()->join('store_settings', 'store_settings.store_id', '=', 'stores.id')
            ->where('store_settings.max_parcel_capacity', '>', 0)
            ->whereRaw('(store_settings.current_parcel_count + store_settings.reserved_parcel_count) * 10 >= store_settings.max_parcel_capacity * 9');
    }

    /** Stores the network has taken on: approved, or approved once and made inactive since. */
    public function scopeOnNetwork(Builder $query): void
    {
        $query->whereIn('stores.application_status', [StoreApplicationStatus::Approved->value, StoreApplicationStatus::Inactive->value]);
    }

    /** Listed stores whose free credits (ledger balance less reserved parcels) are at the owner's low warning or below. */
    public function scopeLowCredit(Builder $query): void
    {
        $query->listed()->whereRaw(
            '(SELECT COALESCE(SUM(delta), 0) FROM store_credit_ledger_entries WHERE store_credit_ledger_entries.store_id = stores.id)'
            .' - COALESCE((SELECT reserved_parcel_count FROM store_settings WHERE store_settings.store_id = stores.id), 0) <= ?',
            [StoreCreditBalanceService::LOW_AVAILABLE],
        );
    }

    /** Everything AdminStoreResource prints: owner, settings, counts, `credit_balance` and the visible-rating `ratings_avg`. */
    public function scopeForAdmin(Builder $query): void
    {
        $query->with(['owner.user', 'settings'])->withCount(['bookings', 'ratings'])
            ->withSum('creditLedgerEntries as credit_balance', 'delta')
            ->withAvg(['ratings as ratings_avg' => fn ($ratings) => $ratings->where('is_visible', true)], 'score');
    }

    protected function casts(): array
    {
        return ['latitude' => 'decimal:7', 'longitude' => 'decimal:7', 'application_status' => StoreApplicationStatus::class, 'listing_status' => StoreListingStatus::class, 'submitted_at' => 'datetime', 'reviewed_at' => 'datetime', 'setup_completed_at' => 'datetime'];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(StoreOwnerProfile::class, 'store_owner_profile_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(AdministratorProfile::class, 'reviewed_by_administrator_profile_id');
    }

    public function settings(): HasOne
    {
        return $this->hasOne(StoreSetting::class);
    }

    public function operatingHours(): HasMany
    {
        return $this->hasMany(StoreOperatingHour::class);
    }

    public function paymentMethods(): HasMany
    {
        return $this->hasMany(StorePaymentMethod::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(StoreDocument::class);
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(StoreStatusHistory::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function creditPurchases(): HasMany
    {
        return $this->hasMany(StoreCreditPurchase::class);
    }

    public function creditLedgerEntries(): HasMany
    {
        return $this->hasMany(StoreCreditLedgerEntry::class);
    }

    public function ratings(): HasMany
    {
        return $this->hasMany(Rating::class);
    }
}
