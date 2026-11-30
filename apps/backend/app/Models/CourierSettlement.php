<?php

namespace App\Models;

use App\Enums\CourierSettlementFundingSource;
use App\Enums\CourierSettlementStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CourierSettlement extends Model
{
    protected $fillable = ['parcel_id', 'status', 'funding_source', 'expected_cod_amount', 'actual_cod_amount', 'effective_cod_amount', 'currency', 'approved_adjustment_id', 'paid_at', 'refused_at', 'reversed_at', 'recovered_at', 'lock_version'];

    protected function casts(): array
    {
        return [
            'status' => CourierSettlementStatus::class,
            'funding_source' => CourierSettlementFundingSource::class,
            'expected_cod_amount' => 'decimal:2',
            'actual_cod_amount' => 'decimal:2',
            'effective_cod_amount' => 'decimal:2',
            'paid_at' => 'datetime',
            'refused_at' => 'datetime',
            'reversed_at' => 'datetime',
            'recovered_at' => 'datetime',
        ];
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function approvedAdjustment(): BelongsTo
    {
        return $this->belongsTo(PaymentAdjustment::class, 'approved_adjustment_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(CourierSettlementEvent::class)->orderBy('occurred_at')->orderBy('id');
    }

    public function obligations(): HasMany
    {
        return $this->hasMany(PaymentObligation::class);
    }

    public function disputes(): HasMany
    {
        return $this->hasMany(PaymentDispute::class);
    }
}
