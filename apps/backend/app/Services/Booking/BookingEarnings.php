<?php

namespace App\Services\Booking;

use App\Enums\BookingStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Parcel;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;

/**
 * What a completed, paid booking earned the store: its service fee plus the COD conversion fees it
 * kept (ABOTSARI_PRICING_MODEL.md). COD principal is a pass-through, never income.
 *
 * A parcel's conversion fee counts once the parcel was claimed or its courier payment was recorded:
 * a refusal before payment refunds it (CourierSettlementService::createRefunds). An approved COD
 * adjustment replaces the quoted fee with its revised one, and a reimbursed Deferred-COD advance
 * adds the fee charged on its digital reimbursement. The Deferred-COD premium is not counted yet.
 */
final class BookingEarnings
{
    /** Relations for(), and so the earnings total, reads. */
    public const RELATIONS = ['parcels.courierSettlement.approvedAdjustment', 'parcels.deferredCodRecord'];

    /** Earnings are reported only for a completed booking whose payment the store confirmed. */
    public static function applies(Booking $booking): bool
    {
        return $booking->status === BookingStatus::Completed && $booking->payment_status === PaymentStatus::Confirmed;
    }

    /**
     * Completed bookings whose service fee the store confirmed received, the set earnings are reported
     * over. Legacy bookings carry the confirmation on a payment reference, v2 bookings on an allocation.
     *
     * @return Builder<Booking>
     */
    public static function paidBookings(): Builder
    {
        return Booking::query()->where('status', 'completed')->where('payment_status', 'confirmed')
            ->where(function ($bookings): void {
                $bookings->where(fn ($legacy) => $legacy->where('payment_workflow_version', '<', 2)->whereHas('paymentReferences', fn ($payments) => $payments->where('purpose', 'service_fee')->where('status', 'confirmed')))
                    ->orWhere(fn ($v2) => $v2->where('payment_workflow_version', '>=', 2)->whereHas('paymentObligations', fn ($obligations) => $obligations->where('obligation_type', 'service_fee')->whereHas('allocations.paymentReference', fn ($payments) => $payments->where('status', 'confirmed'))));
            });
    }

    /** @return array{service_fee: string, cod_conversion_fee: string, total: string} */
    public static function for(Booking $booking): array
    {
        $service = Money::toCents((string) $booking->service_fee);
        $conversion = $booking->parcels->sum(fn (Parcel $parcel): int => self::conversionCents($parcel));

        return [
            'service_fee' => Money::formatCents($service),
            'cod_conversion_fee' => Money::formatCents($conversion),
            'total' => Money::formatCents($service + $conversion),
        ];
    }

    /**
     * The window's earnings in one pass: the total and its two parts, the same total by Philippine
     * calendar day and by how the shopper paid the booking, and the Deferred-COD premiums offered
     * on those bookings (reported beside the total, never inside it).
     *
     * @return array{service_fee: string, cod_conversion_fee: string, total: string, days: array<string, string>, by_method: array<string, string>, premium: string, premium_bookings: int}
     */
    public static function summaryOf(Builder $bookings): array
    {
        $service = 0;
        $conversion = 0;
        $days = [];
        $methods = array_fill_keys(array_map(fn (PaymentMethod $method): string => $method->value, PaymentMethod::cases()), 0);
        $premium = 0;
        $premiumBookings = 0;
        // ponytail: sums in PHP so the total and each booking's `earned` share one rule; move to SQL if a store's history gets large.
        (clone $bookings)->with(self::RELATIONS)->each(function (Booking $booking) use (&$service, &$conversion, &$days, &$methods, &$premium, &$premiumBookings): void {
            $earned = self::for($booking);
            $cents = Money::toCents($earned['total']);
            $service += Money::toCents($earned['service_fee']);
            $conversion += Money::toCents($earned['cod_conversion_fee']);
            $day = $booking->completed_at?->timezone('Asia/Manila')->toDateString();
            if ($day !== null) {
                $days[$day] = ($days[$day] ?? 0) + $cents;
            }
            $method = $booking->payment_method?->value;
            if ($method !== null) {
                $methods[$method] = ($methods[$method] ?? 0) + $cents;
            }
            // Only a repaid advance carries a premium the shopper actually paid; pending, unpaid and
            // defaulted ones have none yet.
            $offered = $booking->parcels->sum(fn (Parcel $parcel): int => $parcel->deferredCodRecord?->status === DeferredCodStatus::Reimbursed
                ? Money::toCents((string) ($parcel->deferredCodRecord->premium_fee ?? '0.00'))
                : 0);
            if ($offered > 0) {
                $premium += $offered;
                $premiumBookings++;
            }
        });

        return [
            'service_fee' => Money::formatCents($service),
            'cod_conversion_fee' => Money::formatCents($conversion),
            'total' => Money::formatCents($service + $conversion),
            'days' => array_map(fn (int $cents): string => Money::formatCents($cents), $days),
            'by_method' => array_map(fn (int $cents): string => Money::formatCents($cents), $methods),
            'premium' => Money::formatCents($premium),
            'premium_bookings' => $premiumBookings,
        ];
    }

    private static function conversionCents(Parcel $parcel): int
    {
        $cents = 0;
        $settlement = $parcel->courierSettlement;
        if ($parcel->status === ParcelStatus::Claimed || $settlement?->paid_at !== null) {
            $fee = $settlement?->approvedAdjustment?->revised_conversion_fee ?? $parcel->cod_conversion_fee;
            $cents += Money::toCents((string) ($fee ?? '0.00'));
        }
        $deferred = $parcel->deferredCodRecord;
        if ($deferred?->status === DeferredCodStatus::Reimbursed) {
            $cents += Money::toCents((string) ($deferred->digital_conversion_fee ?? '0.00'));
        }

        return $cents;
    }
}
