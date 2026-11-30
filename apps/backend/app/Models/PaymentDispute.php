<?php

namespace App\Models;

use App\Enums\DisputeResolutionDisposition;
use App\Enums\DisputeStatus;
use App\Enums\PaymentTransition;
use Database\Factories\PaymentDisputeFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PaymentDispute extends Model
{
    /** @use HasFactory<PaymentDisputeFactory> */
    use HasFactory;

    protected $fillable = ['booking_id', 'parcel_id', 'payment_obligation_id', 'payment_adjustment_id', 'courier_settlement_id', 'opened_by_user_id', 'resolved_by_administrator_profile_id', 'status', 'affected_transition', 'summary', 'evidence_file_id', 'resolution_notes', 'resolution_disposition', 'opened_at', 'resolved_at'];

    protected function casts(): array
    {
        return ['status' => DisputeStatus::class, 'affected_transition' => PaymentTransition::class, 'resolution_disposition' => DisputeResolutionDisposition::class, 'opened_at' => 'datetime', 'resolved_at' => 'datetime'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function obligation(): BelongsTo
    {
        return $this->belongsTo(PaymentObligation::class, 'payment_obligation_id');
    }

    public function adjustment(): BelongsTo
    {
        return $this->belongsTo(PaymentAdjustment::class, 'payment_adjustment_id');
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by_user_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(AdministratorProfile::class, 'resolved_by_administrator_profile_id');
    }

    public function evidenceFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'evidence_file_id');
    }

    public function evidence(): HasMany
    {
        return $this->hasMany(PaymentDisputeEvidence::class);
    }

    public function courierSettlement(): BelongsTo
    {
        return $this->belongsTo(CourierSettlement::class);
    }
}
