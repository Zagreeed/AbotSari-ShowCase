<?php

namespace App\Services\Payment;

use App\Enums\AdjustmentStatus;
use App\Enums\CodFundingMode;
use App\Enums\CourierSettlementFundingSource;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\PaymentObligation;
use App\Support\Money;

final class CourierSettlementService
{
    public function __construct(private readonly PaymentObligationSatisfaction $satisfaction) {}

    public function fundingSource(Parcel $parcel): CourierSettlementFundingSource
    {
        if ($parcel->deferredCodRecord?->accepted_at) {
            return CourierSettlementFundingSource::StoreDeferredCod;
        }

        return match ($parcel->cod_funding_mode) {
            CodFundingMode::Cash => CourierSettlementFundingSource::PrefundedCash,
            CodFundingMode::Digital => CourierSettlementFundingSource::PrefundedDigital,
            CodFundingMode::Mixed => CourierSettlementFundingSource::PrefundedMixed,
            default => CourierSettlementFundingSource::LegacyUnspecified,
        };
    }

    public function approvedAdjustment(Parcel $parcel, string $actual): ?PaymentAdjustment
    {
        if (Money::toCents((string) $parcel->cod_amount) === Money::toCents($actual)) {
            return null;
        }
        $adjustment = $parcel->paymentAdjustments()->with(['obligations.allocations', 'disputes'])
            ->whereIn('status', [AdjustmentStatus::ShopperApproved, AdjustmentStatus::Resolved])
            ->latest('id')->first();
        if (! $adjustment
            || Money::toCents((string) $adjustment->revised_cod_amount) !== Money::toCents($actual)
            || $adjustment->disputes->contains(fn ($dispute): bool => $dispute->status->value === 'open')
            || $adjustment->obligations->contains(fn ($obligation): bool => $this->satisfaction->outstandingCents($obligation) !== 0)) {
            throw new BusinessRuleException('COURIER_SETTLEMENT_AMOUNT_MISMATCH', 'The actual COD amount requires an approved, fully reconciled, undisputed matching adjustment.', 409);
        }

        return $adjustment;
    }

    public function createRefunds(Booking $booking, Parcel $parcel, CourierSettlement $settlement, bool $includeConversion): void
    {
        $types = [PaymentObligationType::CodPrincipal];
        if ($includeConversion) {
            $types[] = PaymentObligationType::CodConversionFee;
        }
        $inbound = $booking->paymentObligations()->with('allocations')
            ->where('parcel_id', $parcel->id)->where('direction', PaymentDirection::Inbound)
            ->whereIn('obligation_type', $types)->whereNull('voided_at')->lockForUpdate()->get();
        foreach ($inbound as $obligation) {
            if ($this->satisfaction->outstandingCents($obligation) !== 0) {
                continue;
            }
            PaymentObligation::query()->firstOrCreate(
                ['source_key' => "phase7:courier-refund:{$settlement->id}:{$obligation->id}"],
                [
                    'booking_id' => $booking->id,
                    'parcel_id' => $parcel->id,
                    'courier_settlement_id' => $settlement->id,
                    'obligation_type' => PaymentObligationType::Refund,
                    'direction' => PaymentDirection::Outbound,
                    'due_stage' => PaymentDueStage::AdjustmentResolution,
                    'payment_method' => $obligation->payment_method,
                    'amount' => $obligation->amount,
                    'currency' => $obligation->currency,
                ],
            );
        }
    }

    public function cancelDeferred(Parcel $parcel): void
    {
        $record = $parcel->deferredCodRecord()->lockForUpdate()->first();
        if (! $record || $record->status === DeferredCodStatus::Cancelled) {
            return;
        }
        $record->update(['status' => DeferredCodStatus::Cancelled, 'cancelled_at' => now()]);
        // The whole claim set, not just the principal: bind() also creates the premium and, on a
        // digital reimbursement, the conversion fee. Leaving either outstanding makes
        // CourierSettlementEligibility::forRelease() block the parcel forever.
        $parcel->paymentObligations()->whereIn('obligation_type', PaymentObligationType::deferredClaimSet())
            ->whereNull('voided_at')->update(['voided_at' => now()]);
    }

    public function expireParcel(Booking $booking, Parcel $parcel): void
    {
        if ($parcel->status !== ParcelStatus::Pending) {
            return;
        }
        $settings = $booking->store->settings()->lockForUpdate()->firstOrFail();
        if ((int) $settings->reserved_parcel_count < 1) {
            throw new BusinessRuleException('BOOKING_RESERVATION_INVALID', 'The parcel capacity reservation is unavailable.', 409);
        }
        $parcel->update(['status' => ParcelStatus::Expired, 'expired_at' => now()]);
        $settings->decrement('reserved_parcel_count');
    }

    public function finalizeBooking(Booking $booking): void
    {
        if ($booking->parcels()->whereNotIn('status', [ParcelStatus::Claimed, ParcelStatus::Expired])->exists()) {
            return;
        }
        $claimed = $booking->parcels()->where('status', ParcelStatus::Claimed)->exists();
        $booking->update($claimed
            ? ['status' => 'completed', 'completed_at' => now()]
            : ['status' => 'expired', 'expired_at' => now()]);
    }
}
