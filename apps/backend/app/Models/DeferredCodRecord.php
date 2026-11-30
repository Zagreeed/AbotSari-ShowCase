<?php

namespace App\Models;

use App\Enums\DeferredCodStatus;
use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

class DeferredCodRecord extends Model
{
    use HasFactory;

    protected $fillable = ['parcel_id', 'cod_amount', 'max_coverage', 'currency', 'conversion_enabled_snapshot', 'conversion_rate_snapshot', 'premium_rate_snapshot', 'premium_fee', 'digital_conversion_fee', 'digital_reimbursement_total', 'reimbursement_method', 'status', 'requested_at', 'accepted_at', 'paid_by_store_at', 'reimbursement_due_at', 'reimbursed_at', 'defaulted_at', 'cancelled_at', 'default_reason', 'lock_version'];

    protected function casts(): array
    {
        return ['cod_amount' => 'decimal:2', 'max_coverage' => 'decimal:2', 'conversion_enabled_snapshot' => 'boolean', 'conversion_rate_snapshot' => 'decimal:2', 'premium_rate_snapshot' => 'decimal:2', 'premium_fee' => 'decimal:2', 'digital_conversion_fee' => 'decimal:2', 'digital_reimbursement_total' => 'decimal:2', 'reimbursement_method' => PaymentMethod::class, 'status' => DeferredCodStatus::class, 'requested_at' => 'datetime', 'accepted_at' => 'datetime', 'paid_by_store_at' => 'datetime', 'reimbursement_due_at' => 'datetime', 'reimbursed_at' => 'datetime', 'defaulted_at' => 'datetime', 'cancelled_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(function (DeferredCodRecord $record): void {
            $snapshots = ['currency', 'conversion_enabled_snapshot', 'conversion_rate_snapshot', 'premium_rate_snapshot', 'premium_fee', 'digital_conversion_fee', 'digital_reimbursement_total'];
            if ($record->getOriginal('accepted_at') !== null && $record->isDirty($snapshots)) {
                throw new LogicException('Deferred-COD acceptance snapshots are immutable.');
            }
            if ($record->getOriginal('reimbursement_method') !== null && $record->isDirty('reimbursement_method')) {
                throw new LogicException('The Deferred-COD reimbursement method is immutable.');
            }
        });
    }

    /**
     * What the shopper repays, in SQL: the COD amount in cash (or while no method is chosen), or the
     * digital total with its conversion fee when they repay by wallet. Rounded so SQLite's float sums stay cents.
     */
    public const OWED_SUM_SQL = "ROUND(SUM(CASE WHEN deferred_cod_records.reimbursement_method IS NULL OR deferred_cod_records.reimbursement_method = 'cash' THEN deferred_cod_records.cod_amount ELSE COALESCE(deferred_cod_records.digital_reimbursement_total, deferred_cod_records.cod_amount) END), 2)";

    /** The store paid the courier and the shopper's repayment date has passed. */
    public function scopeOverdue(Builder $query): void
    {
        $query->where('deferred_cod_records.status', DeferredCodStatus::PaidByStore->value)->where('deferred_cod_records.reimbursement_due_at', '<=', now());
    }

    /** Joins each record to its booking's shopper profile, so `shopper_profiles.user_id` names who owes it. */
    public function scopeWithShopper(Builder $query): void
    {
        $query->join('parcels', 'parcels.id', '=', 'deferred_cod_records.parcel_id')
            ->join('bookings', 'bookings.id', '=', 'parcels.booking_id')
            ->join('shopper_profiles', 'shopper_profiles.id', '=', 'bookings.shopper_profile_id');
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function paymentReferences(): HasMany
    {
        return $this->hasMany(PaymentReference::class);
    }
}
