<?php

namespace App\Models;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Support\Money;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends Model
{
    use HasFactory;

    protected $fillable = ['shopper_profile_id', 'store_id', 'booking_type', 'status', 'service_fee', 'currency', 'payment_method', 'payment_status', 'payment_workflow_version', 'response_deadline_at', 'payment_due_at', 'payment_correction_due_at', 'payment_review_paused_at', 'payment_review_reference_id', 'notes', 'accepted_terms_version', 'terms_accepted_at', 'store_terms_version_snapshot', 'store_terms_snapshot', 'decision_reason', 'cancellation_reason', 'accepted_at', 'activated_at', 'completed_at', 'declined_at', 'cancelled_at', 'expired_at', 'lock_version', 'client_request_id', 'submitted_pricing_snapshot'];

    protected $hidden = ['store_terms_snapshot'];

    protected function casts(): array
    {
        return ['submitted_pricing_snapshot' => 'array', 'booking_type' => BookingType::class, 'status' => BookingStatus::class, 'service_fee' => 'decimal:2', 'payment_method' => PaymentMethod::class, 'payment_status' => PaymentStatus::class, 'payment_workflow_version' => 'integer', 'response_deadline_at' => 'datetime', 'payment_due_at' => 'datetime', 'payment_correction_due_at' => 'datetime', 'payment_review_paused_at' => 'datetime', 'terms_accepted_at' => 'datetime', 'store_terms_snapshot' => 'encrypted:array', 'accepted_at' => 'datetime', 'activated_at' => 'datetime', 'completed_at' => 'datetime', 'declined_at' => 'datetime', 'cancelled_at' => 'datetime', 'expired_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(function (Booking $booking): void {
            if ($booking->isDirty('submitted_pricing_snapshot')) {
                throw new \LogicException('Submitted pricing is immutable.');
            }
        });
    }

    /**
     * True when nothing is owed before activation and the whole booking settles in one cash
     * payment at the counter when the shopper claims. Cash on an On-Demand booking is reachable
     * only through the all-Deferred path — every other On-Demand shape still rejects it in
     * `StoreEligibilityService::evaluate()` — so those two columns are the whole predicate.
     */
    public function settlesAtClaim(): bool
    {
        return $this->booking_type === BookingType::OnDemand && $this->payment_method === PaymentMethod::Cash;
    }

    /**
     * The payment window running on a `payment_required` booking, or null when none is: any other
     * status, or a review pause, which stops `ExpireBookings` and is added back to the window when
     * the review ends (`ConfirmServiceFeePayment`). Once a receipt is rejected the correction
     * window replaces the original one.
     */
    public function paymentDeadline(): ?CarbonInterface
    {
        if ($this->status !== BookingStatus::PaymentRequired || $this->payment_review_paused_at !== null) {
            return null;
        }

        return $this->payment_correction_due_at ?? $this->payment_due_at;
    }

    /**
     * What the shopper still owes to activate this booking, per payment method, from its unvoided
     * inbound activation obligations less their allocations. Reads the loaded relations only.
     *
     * @return list<array{payment_method: string, amount: string}>
     */
    public function activationOutstanding(): array
    {
        $owed = [];
        foreach ($this->paymentObligations as $obligation) {
            if ($obligation->voided_at !== null || $obligation->direction !== PaymentDirection::Inbound
                || $obligation->due_stage !== PaymentDueStage::Activation || $obligation->payment_method === null) {
                continue;
            }
            $cents = Money::toCents((string) $obligation->amount)
                - $obligation->allocations->sum(fn ($allocation): int => Money::toCents((string) $allocation->amount));
            $method = $obligation->payment_method->value;
            $owed[$method] = ($owed[$method] ?? 0) + max(0, $cents);
        }

        return collect($owed)->filter()->map(fn (int $cents, string $method): array => [
            'payment_method' => $method,
            'amount' => Money::formatCents($cents),
        ])->values()->all();
    }

    public function shopper(): BelongsTo
    {
        return $this->belongsTo(ShopperProfile::class, 'shopper_profile_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function parcels(): HasMany
    {
        return $this->hasMany(Parcel::class)->orderBy('position');
    }

    public function rating(): HasOne
    {
        return $this->hasOne(Rating::class);
    }

    public function paymentReferences(): HasMany
    {
        return $this->hasMany(PaymentReference::class);
    }

    public function bookingCredentials(): HasMany
    {
        return $this->hasMany(BookingCredential::class);
    }

    public function paymentReceiverSnapshots(): HasMany
    {
        return $this->hasMany(PaymentReceiverSnapshot::class);
    }

    public function paymentObligations(): HasMany
    {
        return $this->hasMany(PaymentObligation::class);
    }

    public function paymentAdjustments(): HasMany
    {
        return $this->hasMany(PaymentAdjustment::class);
    }

    public function paymentDisputes(): HasMany
    {
        return $this->hasMany(PaymentDispute::class);
    }

    public function paymentReviewReference(): BelongsTo
    {
        return $this->belongsTo(PaymentReference::class, 'payment_review_reference_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(BookingEvent::class);
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class);
    }

    public function creditLedgerEntries(): HasMany
    {
        return $this->hasMany(StoreCreditLedgerEntry::class);
    }
}
