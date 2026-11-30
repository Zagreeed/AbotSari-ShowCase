<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use LogicException;

class PaymentReference extends Model
{
    use HasFactory;

    protected $fillable = ['booking_id', 'deferred_cod_record_id', 'store_credit_purchase_id', 'purpose', 'submitted_by_user_id', 'verified_by_user_id', 'payment_method', 'amount', 'expected_amount', 'variance_amount', 'currency', 'external_reference', 'proof_file_id', 'status', 'rejection_reason', 'submitted_at', 'verified_at', 'rejected_at'];

    protected function casts(): array
    {
        return ['purpose' => PaymentPurpose::class, 'payment_method' => PaymentMethod::class, 'amount' => 'decimal:2', 'expected_amount' => 'decimal:2', 'variance_amount' => 'decimal:2', 'status' => PaymentStatus::class, 'submitted_at' => 'datetime', 'verified_at' => 'datetime', 'rejected_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::creating(function (PaymentReference $reference): void {
            $reference->expected_amount ??= $reference->amount;
            $reference->variance_amount ??= '0.00';
        });
        static::updating(function (PaymentReference $reference): void {
            if ($reference->isDirty(['amount', 'expected_amount', 'variance_amount'])) {
                throw new LogicException('Payment amounts and variance are immutable.');
            }
        });
    }

    /**
     * A wallet proof the store owner sent back. Cash is never a proof to return, so it never counts
     * toward the one correction a booking gets.
     */
    public function isReturnedProof(): bool
    {
        return $this->status === PaymentStatus::Rejected
            && $this->payment_method !== PaymentMethod::Cash
            && in_array($this->purpose, [PaymentPurpose::ServiceFee, PaymentPurpose::BookingPayment], true);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function deferredCodRecord(): BelongsTo
    {
        return $this->belongsTo(DeferredCodRecord::class);
    }

    public function creditPurchase(): BelongsTo
    {
        return $this->belongsTo(StoreCreditPurchase::class, 'store_credit_purchase_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by_user_id');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by_user_id');
    }

    public function proofFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'proof_file_id');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(PaymentAllocation::class);
    }

    public function allocationIntents(): HasMany
    {
        return $this->hasMany(PaymentAllocationIntent::class);
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(PaymentAdjustment::class);
    }

    public function confirmedReferenceClaim(): HasOne
    {
        return $this->hasOne(ConfirmedPaymentReferenceClaim::class);
    }
}
