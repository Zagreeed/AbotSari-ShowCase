<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StoreSetting extends Model
{
    use HasFactory;

    protected $fillable = ['store_id', 'small_parcel_fee', 'medium_parcel_fee', 'max_parcel_capacity', 'current_parcel_count', 'reserved_parcel_count', 'deferred_cod_enabled', 'max_deferred_cod_amount', 'deferred_cod_premium_rate', 'digital_cod_prefunding_enabled', 'cod_conversion_enabled', 'cod_conversion_rate', 'max_digital_cod_amount', 'mixed_cod_funding_enabled', 'lock_version'];

    protected function casts(): array
    {
        return ['small_parcel_fee' => 'decimal:2', 'medium_parcel_fee' => 'decimal:2', 'deferred_cod_enabled' => 'boolean', 'max_deferred_cod_amount' => 'decimal:2', 'deferred_cod_premium_rate' => 'decimal:2', 'digital_cod_prefunding_enabled' => 'boolean', 'cod_conversion_enabled' => 'boolean', 'cod_conversion_rate' => 'decimal:2', 'max_digital_cod_amount' => 'decimal:2', 'mixed_cod_funding_enabled' => 'boolean'];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }
}
