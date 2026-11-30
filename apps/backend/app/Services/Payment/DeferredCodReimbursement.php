<?php

namespace App\Services\Payment;

use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Support\Money;
use Illuminate\Support\Collection;

final class DeferredCodReimbursement
{
    public function __construct(private readonly PaymentObligationSatisfaction $satisfaction) {}

    /** @return Collection<int, PaymentObligation> */
    public function bind(Booking $booking, Parcel $parcel, DeferredCodRecord $record, PaymentMethod $method): Collection
    {
        if ($record->reimbursement_method !== null && $record->reimbursement_method !== $method) {
            throw new BusinessRuleException('DEFERRED_COD_METHOD_LOCKED', 'The reimbursement method was already selected and cannot be changed.', 409);
        }

        $receiverId = null;
        if ($method !== PaymentMethod::Cash) {
            // A claim-settled booking pays its service fee, principal and premium as one cash
            // payment at the counter. A digital reimbursement would leave the cash fee with no
            // reference that can allocate it, because the allocator matches on payment method.
            if ($booking->settlesAtClaim()) {
                throw new BusinessRuleException('DEFERRED_COD_DIGITAL_UNAVAILABLE', 'This booking is reimbursed in cash at the store, together with its service fee.', 409);
            }
            if ($record->currency === null
                || $record->conversion_rate_snapshot === null
                || $record->digital_conversion_fee === null
                || $record->digital_reimbursement_total === null) {
                throw new BusinessRuleException('DEFERRED_COD_DIGITAL_UNAVAILABLE', 'Digital reimbursement is unavailable because acceptance-time terms were not captured.', 409);
            }
            $receiverId = PaymentReceiverSnapshot::query()
                ->where('booking_id', $booking->id)
                ->where('provider', $method)
                ->lockForUpdate()
                ->value('id');
            if ($receiverId === null) {
                throw new BusinessRuleException('DEFERRED_COD_DIGITAL_UNAVAILABLE', 'Digital reimbursement is unavailable for this acceptance-time provider.', 409);
            }
        }

        $principal = PaymentObligation::query()
            ->where('booking_id', $booking->id)
            ->where('parcel_id', $parcel->id)
            ->where('obligation_type', PaymentObligationType::DeferredCodReimbursement)
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', PaymentDueStage::Claim)
            ->whereNull('voided_at')
            ->lockForUpdate()
            ->oldest('id')
            ->first();
        if (! $principal) {
            $principal = PaymentObligation::query()->create([
                'booking_id' => $booking->id,
                'parcel_id' => $parcel->id,
                'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
                'direction' => PaymentDirection::Inbound,
                'due_stage' => PaymentDueStage::Claim,
                'amount' => $record->cod_amount,
                'currency' => $record->currency ?? $booking->currency,
                'source_key' => "v2:{$booking->id}:deferred:{$record->id}",
            ]);
        }
        if ($principal->parcel_id !== $parcel->id
            || $principal->obligation_type !== PaymentObligationType::DeferredCodReimbursement
            || Money::toCents((string) $principal->amount) !== Money::toCents((string) $record->cod_amount)) {
            throw new BusinessRuleException('DEFERRED_COD_OBLIGATION_INVALID', 'The Deferred-COD principal obligation is inconsistent.', 409);
        }
        if ($principal->payment_method !== null && $principal->payment_method !== $method) {
            throw new BusinessRuleException('DEFERRED_COD_METHOD_LOCKED', 'The reimbursement obligation was already bound to another method.', 409);
        }
        $principal->update([
            'payment_method' => $method,
            'payment_receiver_snapshot_id' => $receiverId,
        ]);

        if ($method !== PaymentMethod::Cash && Money::toCents((string) $record->digital_conversion_fee) > 0) {
            PaymentObligation::query()->firstOrCreate([
                'source_key' => "phase6:deferred-conversion:{$record->id}",
            ], [
                'booking_id' => $booking->id,
                'parcel_id' => $parcel->id,
                'obligation_type' => PaymentObligationType::CodConversionFee,
                'direction' => PaymentDirection::Inbound,
                'due_stage' => PaymentDueStage::Claim,
                'payment_method' => $method,
                'payment_receiver_snapshot_id' => $receiverId,
                'amount' => $record->digital_conversion_fee,
                'currency' => $record->currency,
            ]);
        }

        // The premium prices the store's risk in fronting its own cash, so it is owed whichever way
        // the shopper reimburses, and stays its own line rather than folded into the principal.
        if ($record->premium_fee !== null && Money::toCents((string) $record->premium_fee) > 0) {
            PaymentObligation::query()->firstOrCreate([
                'source_key' => "v2:{$booking->id}:deferred-premium:{$record->id}",
            ], [
                'booking_id' => $booking->id,
                'parcel_id' => $parcel->id,
                'obligation_type' => PaymentObligationType::DeferredCodPremium,
                'direction' => PaymentDirection::Inbound,
                'due_stage' => PaymentDueStage::Claim,
                'payment_method' => $method,
                'payment_receiver_snapshot_id' => $receiverId,
                'amount' => $record->premium_fee,
                'currency' => $record->currency ?? $booking->currency,
            ]);
        }

        if ($record->reimbursement_method === null) {
            $record->update(['reimbursement_method' => $method]);
        }

        return $this->obligations($parcel, true)
            ->concat(array_filter([$this->bookingServiceFee($booking, true)]))
            ->values();
    }

    /**
     * The booking-level cash service fee a claim-settled booking pays at the counter, while it is
     * still outstanding. It is deliberately not in `deferredClaimSet()`: that set is parcel-scoped,
     * and this is one fee for the whole booking, settled by whichever claim comes first and already
     * satisfied for every claim after it.
     */
    public function bookingServiceFee(Booking $booking, bool $lock = false): ?PaymentObligation
    {
        if (! $booking->settlesAtClaim()) {
            return null;
        }
        $query = $booking->paymentObligations()
            ->with('allocations')
            ->whereNull('parcel_id')
            ->where('obligation_type', PaymentObligationType::ServiceFee)
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', PaymentDueStage::Claim)
            ->whereNull('voided_at')
            ->oldest('id');
        if ($lock) {
            $query->lockForUpdate();
        }
        $fee = $query->first();

        return $fee && $this->satisfaction->outstandingCents($fee) > 0 ? $fee : null;
    }

    /** @return Collection<int, PaymentObligation> */
    public function obligations(Parcel $parcel, bool $lock = false): Collection
    {
        $query = $parcel->paymentObligations()
            ->with('allocations')
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', PaymentDueStage::Claim)
            ->whereIn('obligation_type', PaymentObligationType::deferredClaimSet())
            ->whereNull('voided_at')
            ->orderBy('id');
        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get();
    }

    public function isSatisfied(Parcel $parcel, bool $lock = false): bool
    {
        $obligations = $this->obligations($parcel, $lock);
        $hasPrincipal = $obligations->contains(fn (PaymentObligation $obligation): bool => $obligation->obligation_type === PaymentObligationType::DeferredCodReimbursement);

        return $hasPrincipal && $this->satisfaction->allSatisfied($obligations);
    }

    public function allClaimObligationsSatisfied(Parcel $parcel, bool $lock = false): bool
    {
        // The booking's own claim-stage fee gates this release too. Once the first claim settles
        // it, `bookingServiceFee()` returns null and every later claim passes straight through.
        if ($this->bookingServiceFee($parcel->booking()->firstOrFail(), $lock) !== null) {
            return false;
        }

        $query = $parcel->paymentObligations()
            ->with('allocations')
            ->where('due_stage', PaymentDueStage::Claim)
            ->whereNull('voided_at')
            ->orderBy('id');
        if ($lock) {
            $query->lockForUpdate();
        }
        $obligations = $query->get();

        return $obligations->isNotEmpty()
            && $this->isSatisfied($parcel, $lock)
            && $this->satisfaction->allSatisfied($obligations);
    }
}
