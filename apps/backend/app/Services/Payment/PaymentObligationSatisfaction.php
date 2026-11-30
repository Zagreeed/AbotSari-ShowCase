<?php

namespace App\Services\Payment;

use App\Enums\BookingStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use App\Support\Money;
use Illuminate\Support\Collection;

final class PaymentObligationSatisfaction
{
    public function outstandingCents(PaymentObligation $obligation): int
    {
        if ($obligation->voided_at !== null) {
            return 0;
        }

        $obligation->loadMissing('allocations');
        $allocated = $obligation->allocations->sum(fn ($allocation): int => Money::toCents((string) $allocation->amount));

        return Money::toCents((string) $obligation->amount) - $allocated;
    }

    /** @return Collection<int, PaymentObligation> */
    public function activationObligations(Booking $booking, bool $lock = false): Collection
    {
        $query = $booking->paymentObligations()
            ->with('allocations')
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', PaymentDueStage::Activation)
            ->whereNull('voided_at')
            ->orderBy('id');
        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get();
    }

    /** @return Collection<int, PaymentObligation> */
    public function payableObligations(Booking $booking, bool $lock = false): Collection
    {
        $stage = $booking->status === BookingStatus::PaymentRequired
            ? PaymentDueStage::Activation
            : PaymentDueStage::AdjustmentResolution;
        $query = $booking->paymentObligations()
            ->with('allocations')
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', $stage)
            ->whereNull('voided_at')
            ->orderBy('id');
        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get();
    }

    /** @param Collection<int, PaymentObligation> $obligations */
    public function allSatisfied(Collection $obligations): bool
    {
        return $obligations->every(fn (PaymentObligation $obligation): bool => $this->outstandingCents($obligation) === 0);
    }

    /** @param Collection<int, PaymentObligation> $obligations */
    public function outstandingForMethod(Collection $obligations, PaymentMethod $method): int
    {
        return $obligations->where('payment_method', $method)->sum(fn (PaymentObligation $obligation): int => $this->outstandingCents($obligation));
    }

    /** @param Collection<int, PaymentObligation> $obligations @return list<PaymentMethod> */
    public function outstandingDigitalMethods(Collection $obligations): array
    {
        return $obligations
            ->filter(fn (PaymentObligation $obligation): bool => $obligation->payment_method !== null
                && $obligation->payment_method !== PaymentMethod::Cash
                && $this->outstandingCents($obligation) > 0)
            ->pluck('payment_method')
            ->unique(fn (PaymentMethod $method): string => $method->value)
            ->values()
            ->all();
    }

    /**
     * The submitted reference a booking's payment-review pause hangs on, or null when the clock must
     * keep running: cash is still owed, or a digital provider is still owed with nothing submitted
     * for it. One wallet's receipt never pauses the deadline for another wallet's unpaid balance.
     *
     * @param  Collection<int, PaymentObligation>  $obligations
     */
    public function reviewPausingReference(Booking $booking, Collection $obligations): ?PaymentReference
    {
        if ($this->outstandingForMethod($obligations, PaymentMethod::Cash) > 0) {
            return null;
        }
        $submitted = $booking->paymentReferences()->where('status', PaymentStatus::Submitted)
            ->lockForUpdate()->oldest('submitted_at')->get();
        $submittedMethods = $submitted
            ->map(fn (PaymentReference $reference): string => $reference->payment_method instanceof PaymentMethod ? $reference->payment_method->value : (string) $reference->payment_method)
            ->all();
        $covered = collect($this->outstandingDigitalMethods($obligations))
            ->every(fn (PaymentMethod $method): bool => in_array($method->value, $submittedMethods, true));

        return $covered ? $submitted->first() : null;
    }

    /** @param Collection<int, PaymentObligation> $obligations */
    public function serviceFeeSatisfied(Collection $obligations): bool
    {
        $serviceFee = $obligations->first(fn (PaymentObligation $obligation): bool => $obligation->obligation_type === PaymentObligationType::ServiceFee);

        return $serviceFee !== null && $this->outstandingCents($serviceFee) === 0;
    }
}
