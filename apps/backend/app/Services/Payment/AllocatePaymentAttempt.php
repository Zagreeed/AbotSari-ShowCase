<?php

namespace App\Services\Payment;

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentPurpose;
use App\Exceptions\BusinessRuleException;
use App\Models\PaymentAllocation;
use App\Models\PaymentReference;
use App\Support\Money;

final class AllocatePaymentAttempt
{
    public function __construct(private readonly PaymentObligationSatisfaction $satisfaction) {}

    public function handle(PaymentReference $attempt): void
    {
        $booking = $attempt->booking()->lockForUpdate()->firstOrFail();
        // A claim-settled booking owes nothing at activation, so its service-fee payment can only be
        // the cash fee collected at the counter on its own (when no deferred parcel carries it).
        $claimFee = $attempt->purpose === PaymentPurpose::ServiceFee && $booking->settlesAtClaim();
        $stage = match (true) {
            $attempt->purpose === PaymentPurpose::Adjustment => PaymentDueStage::AdjustmentResolution,
            $attempt->purpose === PaymentPurpose::DeferredCodReimbursement, $claimFee => PaymentDueStage::Claim,
            default => PaymentDueStage::Activation,
        };
        $query = $booking->paymentObligations()->lockForUpdate()
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', $stage)
            ->where('payment_method', $attempt->payment_method);
        if ($attempt->purpose === PaymentPurpose::DeferredCodReimbursement) {
            $parcelId = $attempt->deferredCodRecord()->value('parcel_id');
            // This parcel's claim set, plus the booking's own claim-stage service fee when it has
            // one: a claim-settled booking hands all of it over in the same counter payment.
            $query->where(fn ($scope) => $scope
                ->where(fn ($parcelScoped) => $parcelScoped->where('parcel_id', $parcelId)
                    ->whereIn('obligation_type', PaymentObligationType::deferredClaimSet()))
                ->orWhere(fn ($bookingScoped) => $bookingScoped->whereNull('parcel_id')
                    ->where('obligation_type', PaymentObligationType::ServiceFee)));
        }
        if ($claimFee) {
            $query->whereNull('parcel_id')->where('obligation_type', PaymentObligationType::ServiceFee);
        }
        $obligations = $query->orderBy('id')->get();
        PaymentAllocation::query()->whereIn('payment_obligation_id', $obligations->pluck('id'))->lockForUpdate()->get();
        $booking->paymentAdjustments()->lockForUpdate()->get();
        $obligations->load('allocations');
        $due = $obligations->sum(fn ($obligation): int => $this->satisfaction->outstandingCents($obligation));
        if ($obligations->isEmpty() || $obligations->pluck('currency')->unique()->all() !== [$attempt->currency]) {
            throw new BusinessRuleException('PAYMENT_ALLOCATION_INCOMPATIBLE', 'The payment currency is incompatible with its obligations.', 409);
        }
        $receiverIds = $obligations->pluck('payment_receiver_snapshot_id')->filter()->unique();
        if ($attempt->payment_method !== PaymentMethod::Cash && $receiverIds->count() !== 1) {
            throw new BusinessRuleException('PAYMENT_ALLOCATION_INCOMPATIBLE', 'The payment receiver is incompatible with its obligations.', 409);
        }
        $intents = $attempt->allocationIntents()->lockForUpdate()->orderBy('payment_obligation_id')->get();
        if ($intents->isEmpty()) {
            if ($due !== Money::toCents((string) $attempt->amount)) {
                throw new BusinessRuleException('PAYMENT_AMOUNT_INVALID', 'The payment no longer matches compatible outstanding obligations.', 409);
            }
            $intents = $obligations->map(fn ($obligation) => (object) [
                'payment_obligation_id' => $obligation->id,
                'amount' => Money::formatCents($this->satisfaction->outstandingCents($obligation)),
            ])->filter(fn ($intent): bool => Money::toCents((string) $intent->amount) > 0);
        }

        $byId = $obligations->keyBy('id');
        foreach ($intents as $intent) {
            $obligation = $byId->get($intent->payment_obligation_id);
            $amount = Money::toCents((string) $intent->amount);
            if (! $obligation || $amount > $this->satisfaction->outstandingCents($obligation)) {
                throw new BusinessRuleException('PAYMENT_ALLOCATION_STALE', 'The proposed allocation is stale and can no longer be confirmed.', 409);
            }
            PaymentAllocation::query()->create([
                'payment_reference_id' => $attempt->id,
                'payment_obligation_id' => $obligation->id,
                'amount' => Money::formatCents($amount),
                'currency' => $attempt->currency,
                'source_key' => ($attempt->purpose === PaymentPurpose::DeferredCodReimbursement ? 'phase6' : 'v2').":allocation:{$attempt->id}:{$obligation->id}",
                'allocated_at' => now(),
            ]);
        }

        $this->recordVariance($attempt);
    }

    private function recordVariance(PaymentReference $attempt): void
    {
        $variance = $this->signedCents((string) $attempt->variance_amount);
        if ($variance === 0) {
            return;
        }

        $adjustment = $attempt->adjustments()->create([
            'booking_id' => $attempt->booking_id,
            'created_by_user_id' => $attempt->submitted_by_user_id,
            'adjustment_type' => $variance < 0 ? AdjustmentType::Underpayment : AdjustmentType::Overpayment,
            'status' => $variance < 0 ? AdjustmentStatus::Proposed : AdjustmentStatus::ShopperApproved,
            'expected_amount' => $attempt->expected_amount,
            'submitted_amount' => $attempt->amount,
            'variance_amount' => $attempt->variance_amount,
            'reason' => $variance < 0 ? 'Confirmed payment left an allocated shortfall.' : 'Confirmed payment exceeded compatible outstanding obligations.',
            'proposed_at' => now(),
            'approved_at' => $variance > 0 ? now() : null,
        ]);

        if ($variance > 0) {
            $attempt->booking->paymentObligations()->create([
                'payment_adjustment_id' => $adjustment->id,
                'obligation_type' => PaymentObligationType::Refund,
                'direction' => PaymentDirection::Outbound,
                'due_stage' => PaymentDueStage::AdjustmentResolution,
                'payment_method' => $attempt->payment_method,
                'amount' => Money::formatCents($variance),
                'currency' => $attempt->currency,
                'source_key' => "v2:overpayment-refund:{$attempt->id}",
            ]);
        }
    }

    private function signedCents(string $amount): int
    {
        $negative = str_starts_with($amount, '-');
        $cents = Money::toCents(ltrim($amount, '-'));

        return $negative ? -$cents : $cents;
    }
}
