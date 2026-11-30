<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PaymentAllocationIntent extends Model
{
    use HasFactory;

    protected $fillable = ['payment_reference_id', 'payment_obligation_id', 'amount', 'currency'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Payment allocation intents are immutable.'));
        static::deleting(fn () => throw new LogicException('Payment allocation intents are immutable.'));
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
