<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\Parcel;
use App\Support\Money;

final class ActualCodAdjustmentCalculator
{
    /** @return array{actual_cents: int, digital_cents: int, cash_cents: int, conversion_fee_cents: int, deltas: array<string, int>} */
    public function calculate(Parcel $parcel, string $actualAmount, string $digitalAmount, string $cashAmount): array
    {
        $actual = Money::toCents($actualAmount);
        $digital = Money::toCents($digitalAmount);
        $cash = Money::toCents($cashAmount);
        if ($digital + $cash !== $actual) {
            throw new BusinessRuleException('ACTUAL_COD_FUNDING_TOTAL_MISMATCH', 'Revised cash and digital portions must equal the actual COD amount.', 422);
        }
        if ($digital > 0 && ! in_array($parcel->digital_payment_provider, PaymentMethod::digital(), true)) {
            throw new BusinessRuleException('ACTUAL_COD_PROVIDER_INVALID', 'A revised digital portion requires the acceptance-time digital provider.', 422);
        }

        $rateHundredths = Money::toCents((string) ($parcel->cod_conversion_rate ?? '0.00'));
        // Rounded UP to the whole peso, the same rule CodPricingService priced the original with,
        // so an unchanged digital portion yields a zero fee delta.
        $conversion = intdiv(($digital * $rateHundredths) + 999_999, 1_000_000) * 100;

        return [
            'actual_cents' => $actual,
            'digital_cents' => $digital,
            'cash_cents' => $cash,
            'conversion_fee_cents' => $conversion,
            'deltas' => [
                'cash_principal' => $cash - Money::toCents((string) $parcel->cash_cod_amount),
                'digital_principal' => $digital - Money::toCents((string) $parcel->digital_cod_amount),
                'conversion_fee' => $conversion - Money::toCents((string) $parcel->cod_conversion_fee),
            ],
        ];
    }
}
