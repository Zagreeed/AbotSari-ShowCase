<?php

namespace App\Models;

use App\Enums\CodFundingMode;
use App\Enums\ParcelContentCategory;
use App\Enums\ParcelSize;
use App\Enums\ParcelStatus;
use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Parcel extends Model
{
    use HasFactory;

    protected $fillable = ['booking_id', 'position', 'courier_name', 'tracking_number', 'description', 'size_category', 'content_category', 'is_cod', 'cod_amount', 'allocated_fee', 'is_base_fee', 'cod_funding_mode', 'digital_payment_provider', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total', 'receipt_photo_file_id', 'status', 'expected_from', 'expected_until', 'reservation_expires_at', 'received_by_store_owner_profile_id', 'released_by_store_owner_profile_id', 'received_at', 'claimed_at', 'expired_at', 'lock_version'];

    protected function casts(): array
    {
        return ['size_category' => ParcelSize::class, 'content_category' => ParcelContentCategory::class, 'is_cod' => 'boolean', 'cod_amount' => 'decimal:2', 'allocated_fee' => 'decimal:2', 'is_base_fee' => 'boolean', 'cod_funding_mode' => CodFundingMode::class, 'digital_payment_provider' => PaymentMethod::class, 'digital_cod_amount' => 'decimal:2', 'cash_cod_amount' => 'decimal:2', 'cod_conversion_rate' => 'decimal:2', 'cod_conversion_fee' => 'decimal:2', 'digital_expected_total' => 'decimal:2', 'cash_expected_total' => 'decimal:2', 'status' => ParcelStatus::class, 'expected_from' => 'date', 'expected_until' => 'date', 'reservation_expires_at' => 'datetime', 'received_at' => 'datetime', 'claimed_at' => 'datetime', 'expired_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function receiptPhoto(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'receipt_photo_file_id');
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(StoreOwnerProfile::class, 'received_by_store_owner_profile_id');
    }

    public function releaser(): BelongsTo
    {
        return $this->belongsTo(StoreOwnerProfile::class, 'released_by_store_owner_profile_id');
    }

    public function deferredCodRecord(): HasOne
    {
        return $this->hasOne(DeferredCodRecord::class);
    }

    public function courierSettlement(): HasOne
    {
        return $this->hasOne(CourierSettlement::class);
    }

    /** The most recent delivery issue the store reported for this parcel. */
    public function latestIssue(): HasOne
    {
        return $this->hasOne(ParcelIssue::class)->latestOfMany();
    }

    public function claimCredentials(): HasMany
    {
        return $this->hasMany(ClaimCredential::class);
    }

    public function claimVerifications(): HasMany
    {
        return $this->hasMany(ClaimVerification::class);
    }

    public function creditLedgerEntries(): HasMany
    {
        return $this->hasMany(StoreCreditLedgerEntry::class);
    }

    public function paymentObligations(): HasMany
    {
        return $this->hasMany(PaymentObligation::class);
    }

    public function paymentAdjustments(): HasMany
    {
        return $this->hasMany(PaymentAdjustment::class);
    }

    public function paymentDisputes(): HasMany
    {
        return $this->hasMany(PaymentDispute::class);
    }
}
