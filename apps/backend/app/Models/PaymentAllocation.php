<?php

namespace App\Models;

use Database\Factories\PaymentAllocationFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PaymentAllocation extends Model
{
    /** @use HasFactory<PaymentAllocationFactory> */
    use HasFactory;

    protected $fillable = ['payment_reference_id', 'payment_obligation_id', 'amount', 'currency', 'source_key', 'allocated_at'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'allocated_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Payment allocations are immutable.'));
        static::deleting(fn () => throw new LogicException('Payment allocations are immutable.'));
    }

    public function paymentReference(): BelongsTo
    {
        return $this->belongsTo(PaymentReference::class);
    }

    public function obligation(): BelongsTo
    {
        return $this->belongsTo(PaymentObligation::class, 'payment_obligation_id');
    }
}
