<?php

namespace App\Http\Resources;

use App\Enums\BookingStatus;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Exceptions\BusinessRuleException;
use App\Models\DeferredCodRecord;
use App\Services\Booking\CodPricingService;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin DeferredCodRecord */
class DeferredCodReimbursementBreakdownResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $this->resource->loadMissing([
            'parcel.booking.paymentReceiverSnapshots',
            'parcel.booking.paymentObligations.allocations',
            'parcel.paymentObligations.allocations',
        ]);
        $obligations = $this->parcel->paymentObligations
            ->filter(fn ($obligation): bool => $obligation->due_stage->value === 'claim'
                && $obligation->voided_at === null
                && in_array($obligation->obligation_type, PaymentObligationType::deferredClaimSet(), true));
        $requiredCents = $obligations->sum(fn ($obligation): int => Money::toCents((string) $obligation->amount));
        $allocatedCents = $obligations->sum(fn ($obligation): int => $obligation->allocations->sum(
            fn ($allocation): int => Money::toCents((string) $allocation->amount),
        ));
        $hasPrincipal = $obligations->contains(fn ($obligation): bool => $obligation->obligation_type === PaymentObligationType::DeferredCodReimbursement);
        $premiumFee = (string) ($this->premium_fee ?? '0.00');
        // The booking service fee is only ever a claim-stage obligation on a claim-settled booking,
        // where it is handed over in the same cash payment. Quoting a total without it would
        // understate what the shopper actually pays at the counter. Only what is still outstanding:
        // once an earlier claim has paid it, this parcel's cash payment no longer carries it, and
        // quoting it again would have the owner collect the fee twice.
        $booking = $this->parcel->booking;
        $fee = $booking->paymentObligations
            ->firstWhere(fn ($obligation): bool => $obligation->parcel_id === null
                && $obligation->obligation_type === PaymentObligationType::ServiceFee
                && $obligation->due_stage === PaymentDueStage::Claim
                && $obligation->voided_at === null);
        $serviceFee = Money::formatCents($fee ? max(0, app(PaymentObligationSatisfaction::class)->outstandingCents($fee)) : 0);
        // Before acceptance nothing is snapshotted yet, so the owner reviewing the request would see
        // the bare principal. Price it from the store's current settings instead, exactly as
        // AcceptBooking will snapshot them, with the claim-settled fee it will then owe. It is an
        // estimate until then (is_estimate): the owner can still change those settings. A setting the
        // calculator refuses leaves the bare principal rather than failing the whole booking read.
        $quote = null;
        if ($this->premium_rate_snapshot === null && $booking->status === BookingStatus::Pending) {
            $booking->loadMissing('store.settings');
            try {
                $quote = $booking->store?->settings
                    ? app(CodPricingService::class)->calculateDeferredReimbursement($booking->store->settings, (string) $this->cod_amount, PaymentMethod::Cash)
                    : null;
            } catch (BusinessRuleException) {
                $quote = null;
            }
            if ($quote) {
                $premiumFee = $quote['premium_fee'];
                $serviceFee = $booking->settlesAtClaim() ? (string) $booking->service_fee : '0.00';
            }
        }
        $cashTotal = Money::formatCents(Money::toCents((string) $this->cod_amount) + Money::toCents($premiumFee) + Money::toCents($serviceFee));
        $options = [[
            'payment_method' => 'cash',
            'conversion_fee' => '0.00',
            'premium_fee' => $premiumFee,
            'service_fee' => $serviceFee,
            'total_due' => $cashTotal,
        ]];

        if ($this->digital_reimbursement_total !== null && ! $this->parcel->booking->settlesAtClaim()) {
            $providers = $this->parcel->booking->paymentReceiverSnapshots
                ->whereIn('provider.value', PaymentMethod::digitalValues())
                ->pluck('provider')
                ->unique(fn ($provider): string => $provider->value);
            foreach ($providers as $provider) {
                $options[] = [
                    'payment_method' => $provider->value,
                    'conversion_fee' => (string) $this->digital_conversion_fee,
                    'premium_fee' => $premiumFee,
                    'service_fee' => '0.00',
                    'total_due' => (string) $this->digital_reimbursement_total,
                ];
            }
        }

        $selected = $this->reimbursement_method?->value;
        $selectedTotal = match (true) {
            $selected === null => null,
            $selected === PaymentMethod::Cash->value => $cashTotal,
            default => $this->digital_reimbursement_total,
        };

        return [
            'currency' => (string) ($this->currency ?? $this->parcel->booking->currency ?? 'PHP'),
            'principal_amount' => (string) $this->cod_amount,
            'conversion_rate' => $this->conversion_rate_snapshot === null ? null : (string) $this->conversion_rate_snapshot,
            'premium_rate' => $quote['premium_rate'] ?? ($this->premium_rate_snapshot === null ? null : (string) $this->premium_rate_snapshot),
            'options' => DeferredCodReimbursementOptionResource::collection($options),
            'selected_method' => $selected,
            'selected_total_due' => $selectedTotal === null ? null : (string) $selectedTotal,
            'allocated_amount' => Money::formatCents($allocatedCents),
            'outstanding_amount' => Money::formatCents(max(0, $requiredCents - $allocatedCents)),
            'is_satisfied' => (bool) ($hasPrincipal && $requiredCents === $allocatedCents),
            'is_estimate' => $quote !== null,
        ];
    }
}
