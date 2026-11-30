<?php

namespace App\Models;

use App\Enums\CreditLedgerEntryType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StoreCreditLedgerEntry extends Model
{
    use HasFactory;

    public $timestamps = false;

    protected $fillable = ['store_id', 'store_credit_purchase_id', 'booking_id', 'parcel_id', 'actor_user_id', 'entry_type', 'delta', 'source_key', 'metadata', 'occurred_at'];

    protected function casts(): array
    {
        return ['entry_type' => CreditLedgerEntryType::class, 'metadata' => 'array', 'occurred_at' => 'datetime'];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(StoreCreditPurchase::class, 'store_credit_purchase_id');
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }
}
