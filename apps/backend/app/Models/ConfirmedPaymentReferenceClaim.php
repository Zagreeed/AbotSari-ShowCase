<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class ConfirmedPaymentReferenceClaim extends Model
{
    use HasFactory;

    protected $fillable = ['store_id', 'payment_reference_id', 'provider', 'reference_fingerprint', 'is_backfill', 'claimed_at'];

    protected $hidden = ['reference_fingerprint'];

    protected function casts(): array
    {
        return ['provider' => PaymentMethod::class, 'is_backfill' => 'boolean', 'claimed_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Confirmed payment reference claims are immutable.'));
        static::deleting(fn () => throw new LogicException('Confirmed payment reference claims are immutable.'));
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function paymentReference(): BelongsTo
    {
        return $this->belongsTo(PaymentReference::class);
    }
}
