<?php

namespace App\Services\Payment;

use App\Enums\CourierSettlementStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentStatus;
use App\Enums\PaymentTransition;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PaymentObligation;
use Illuminate\Support\Collection;

final class CourierSettlementEligibility
{
    public function __construct(
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly DeferredCodReimbursement $reimbursement,
    ) {}

    /** @return array{is_eligible: bool, blocking_reasons: list<string>} */
    public function forReceipt(Booking $booking, Parcel $parcel, bool $lock = false): array
    {
        return $this->evaluate($booking, $parcel, PaymentTransition::Receipt, includeDeferred: false, lock: $lock);
    }

    /** @return array{is_eligible: bool, blocking_reasons: list<string>} */
    public function forRelease(Booking $booking, Parcel $parcel, bool $lock = false): array
    {
        return $this->evaluate($booking, $parcel, PaymentTransition::Release, includeDeferred: true, lock: $lock);
    }

    /** @return array{is_eligible: bool, blocking_reasons: list<string>} */
    private function evaluate(Booking $booking, Parcel $parcel, PaymentTransition $transition, bool $includeDeferred, bool $lock): array
    {
        $reasons = [];
        $settlement = $parcel->courierSettlement()->when($lock, fn ($query) => $query->lockForUpdate())->first();
        $deferred = $parcel->deferredCodRecord()->when($lock, fn ($query) => $query->lockForUpdate())->first();
        $includeDeferredObligation = $includeDeferred && ! ($settlement?->status === CourierSettlementStatus::LegacyGrandfathered
            && $deferred?->status?->value === 'reimbursed' && $deferred->reimbursement_method === null);
        if ($booking->payment_workflow_version >= 2 && $parcel->is_cod && (! $settlement || ! in_array($settlement->status, [CourierSettlementStatus::Paid, CourierSettlementStatus::LegacyGrandfathered], true))) {
            $reasons[] = 'courier_settlement_required';
        }

        if ($booking->payment_workflow_version >= 2) {
            $query = $booking->paymentObligations()->with('allocations')->whereNull('voided_at')->where(function ($query) use ($parcel, $includeDeferred, $includeDeferredObligation): void {
                // The activation-stage fee always gates. A claim-settled booking's fee is
                // claim-stage instead, and gates release only: demanding it at receipt would block
                // a parcel on money that is not owed until the shopper is at the counter.
                $query->where(fn ($fee) => $fee->where('obligation_type', PaymentObligationType::ServiceFee)
                    ->whereIn('due_stage', $includeDeferred
                        ? [PaymentDueStage::Activation, PaymentDueStage::Claim]
                        : [PaymentDueStage::Activation]))
                    ->orWhere(function ($query) use ($parcel, $includeDeferredObligation): void {
                        $types = [PaymentObligationType::CodPrincipal, PaymentObligationType::CodConversionFee, PaymentObligationType::Adjustment, PaymentObligationType::Refund];
                        if ($includeDeferredObligation) {
                            // The whole deferred claim set, so a claim-stage obligation added later
                            // cannot slip past release through this gate.
                            $types = [...$types, ...PaymentObligationType::deferredClaimSet()];
                        }
                        $query->where('parcel_id', $parcel->id)->whereIn('obligation_type', $types);
                    });
            })->orderBy('id');
            if ($lock) {
                $query->lockForUpdate();
            }
            /** @var Collection<int, PaymentObligation> $obligations */
            $obligations = $query->get();
            if ($obligations->where('direction', PaymentDirection::Inbound)->contains(fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) !== 0)) {
                $reasons[] = 'outstanding_payment_obligation';
            }
            if ($obligations->where('direction', PaymentDirection::Outbound)->contains(fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) !== 0)) {
                $reasons[] = 'unresolved_refund';
            }
            $adjustments = $parcel->paymentAdjustments()->whereNotIn('status', ['resolved', 'cancelled']);
            if ($lock) {
                $adjustments->lockForUpdate();
            }
            if ($adjustments->exists()) {
                $reasons[] = 'unresolved_adjustment';
            }
        }

        // Release only. These two used to live in CompleteClaimVerification alone, so a scan could
        // answer "eligible" for a parcel the release call would then refuse.
        if ($transition === PaymentTransition::Release) {
            if ($deferred && ($deferred->status !== DeferredCodStatus::Reimbursed
                || ($deferred->reimbursement_method !== null && ! $this->reimbursement->isSatisfied($parcel, $lock)))) {
                $reasons[] = 'deferred_cod_reimbursement_required';
            }
            if ($booking->payment_workflow_version < 2 && ($booking->payment_status !== PaymentStatus::Confirmed
                || ! $booking->paymentReferences()->where('purpose', 'service_fee')->where('status', PaymentStatus::Confirmed)->exists())) {
                $reasons[] = 'service_fee_payment_required';
            }
        }

        $disputes = $booking->paymentDisputes()->where('status', 'open')
            ->where('affected_transition', $transition)
            ->where(fn ($query) => $query->whereNull('parcel_id')->orWhere('parcel_id', $parcel->id));
        if ($lock) {
            $disputes->lockForUpdate();
        }
        if ($disputes->exists()) {
            $reasons[] = 'payment_dispute_gate_blocked';
        }

        return ['is_eligible' => $reasons === [], 'blocking_reasons' => array_values(array_unique($reasons))];
    }
}
