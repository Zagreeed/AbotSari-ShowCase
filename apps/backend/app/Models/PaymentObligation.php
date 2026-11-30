<?php

namespace App\Models;

use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use Database\Factories\PaymentObligationFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PaymentObligation extends Model
{
    /** @use HasFactory<PaymentObligationFactory> */
    use HasFactory;

    protected $fillable = ['booking_id', 'parcel_id', 'payment_adjustment_id', 'courier_settlement_id', 'obligation_type', 'direction', 'due_stage', 'payment_method', 'payment_receiver_snapshot_id', 'amount', 'currency', 'source_key', 'voided_at'];

    protected function casts(): array
    {
        return ['obligation_type' => PaymentObligationType::class, 'direction' => PaymentDirection::class, 'due_stage' => PaymentDueStage::class, 'payment_method' => PaymentMethod::class, 'amount' => 'decimal:2', 'voided_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function adjustment(): BelongsTo
    {
        return $this->belongsTo(PaymentAdjustment::class, 'payment_adjustment_id');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(PaymentAllocation::class);
    }

    public function receiverSnapshot(): BelongsTo
    {
        return $this->belongsTo(PaymentReceiverSnapshot::class, 'payment_receiver_snapshot_id');
    }

    public function disputes(): HasMany
    {
        return $this->hasMany(PaymentDispute::class);
    }

    public function courierSettlement(): BelongsTo
    {
        return $this->belongsTo(CourierSettlement::class);
    }
}
