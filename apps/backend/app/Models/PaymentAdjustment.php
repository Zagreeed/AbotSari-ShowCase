<?php

namespace App\Models;

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use Database\Factories\PaymentAdjustmentFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PaymentAdjustment extends Model
{
    /** @use HasFactory<PaymentAdjustmentFactory> */
    use HasFactory;

    protected $fillable = ['booking_id', 'parcel_id', 'payment_reference_id', 'created_by_user_id', 'adjustment_type', 'status', 'expected_amount', 'submitted_amount', 'variance_amount', 'original_cod_amount', 'revised_cod_amount', 'revised_digital_cod_amount', 'revised_cash_cod_amount', 'revised_conversion_rate', 'revised_conversion_fee', 'reason', 'proposed_at', 'approved_at', 'resolved_at'];

    protected function casts(): array
    {
        return ['adjustment_type' => AdjustmentType::class, 'status' => AdjustmentStatus::class, 'expected_amount' => 'decimal:2', 'submitted_amount' => 'decimal:2', 'variance_amount' => 'decimal:2', 'original_cod_amount' => 'decimal:2', 'revised_cod_amount' => 'decimal:2', 'revised_digital_cod_amount' => 'decimal:2', 'revised_cash_cod_amount' => 'decimal:2', 'revised_conversion_rate' => 'decimal:2', 'revised_conversion_fee' => 'decimal:2', 'proposed_at' => 'datetime', 'approved_at' => 'datetime', 'resolved_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function paymentReference(): BelongsTo
    {
        return $this->belongsTo(PaymentReference::class);
    }

    public function obligations(): HasMany
    {
        return $this->hasMany(PaymentObligation::class);
    }

    public function disputes(): HasMany
    {
        return $this->hasMany(PaymentDispute::class);
    }

    public function evidence(): HasMany
    {
        return $this->hasMany(PaymentAdjustmentEvidence::class);
    }
}
