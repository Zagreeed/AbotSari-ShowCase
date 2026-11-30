<?php

namespace App\Models;

use App\Enums\CreditPurchaseStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StoreCreditPurchase extends Model
{
    use HasFactory;

    protected $fillable = ['store_id', 'credit_plan_id', 'plan_code', 'plan_name', 'parcel_credits', 'amount', 'currency', 'status', 'client_request_id', 'confirmed_by_administrator_profile_id', 'submitted_at', 'confirmed_at', 'failed_at', 'failure_reason', 'checkout_session_id', 'checkout_url'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'status' => CreditPurchaseStatus::class, 'submitted_at' => 'datetime', 'confirmed_at' => 'datetime', 'failed_at' => 'datetime'];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(CreditPlan::class, 'credit_plan_id');
    }

    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(AdministratorProfile::class, 'confirmed_by_administrator_profile_id');
    }

    public function paymentReferences(): HasMany
    {
        return $this->hasMany(PaymentReference::class);
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(StoreCreditLedgerEntry::class);
    }
}
