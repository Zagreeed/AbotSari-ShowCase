<?php

namespace App\Services\Booking;

use App\Enums\CodFundingMode;
use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\PricingPolicy;
use App\Models\StoreSetting;
use App\Support\Money;
use InvalidArgumentException;

final class CodPricingService
{
    /**
     * Store rates are held inside the Administrator policy range when they are written (settings
     * save and policy clamp), so pricing only enforces the hard-limit rail. Reading the policy
     * here would be redundant, and container-free keeps this service directly unit-testable.
     */
    private const MAXIMUM_RATE_HUNDREDTHS = PricingPolicy::MAX_RATE_HUNDREDTHS;

    /**
     * @param  array<int, array{
     *     is_cod: bool,
     *     deferred_cod_requested?: bool,
     *     cod_amount: string,
     *     cod_funding_mode: CodFundingMode|string,
     *     digital_payment_provider: PaymentMethod|string|null,
     *     digital_cod_amount: string,
     *     cash_cod_amount: string
     * }>  $parcels
     * @return array{
     *     parcels: array<int, array{
     *         parcel_index: int,
     *         cod_amount: string,
     *         cod_funding_mode: string,
     *         digital_payment_provider: string|null,
     *         digital_cod_amount: string,
     *         cash_cod_amount: string,
     *         cod_conversion_rate: string,
     *         cod_conversion_fee: string,
     *         digital_expected_total: string,
     *         cash_expected_total: string,
     *         total_expected_amount: string
     *     }>,
     *     totals: array{
     *         cod_amount: string,
     *         digital_cod_amount: string,
     *         cash_cod_amount: string,
     *         cod_conversion_fee: string,
     *         digital_expected_total: string,
     *         cash_expected_total: string,
     *         total_expected_amount: string
     *     }
     * }
     */
    public function calculate(StoreSetting $settings, array $parcels): array
    {
        $rateHundredths = $this->effectiveRateHundredths($settings);
        $maximumDigitalCents = $this->moneyCents((string) $settings->max_digital_cod_amount, 'DIGITAL_COD_MAXIMUM_INVALID');
        $breakdowns = [];
        $totals = [
            'cod_amount' => 0,
            'digital_cod_amount' => 0,
            'cash_cod_amount' => 0,
            'cod_conversion_fee' => 0,
            'digital_expected_total' => 0,
            'cash_expected_total' => 0,
            'total_expected_amount' => 0,
        ];

        foreach ($parcels as $index => $parcel) {
            $mode = $this->fundingMode($parcel['cod_funding_mode'] ?? null);
            $isCod = ($parcel['is_cod'] ?? false) === true;
            $deferred = ($parcel['deferred_cod_requested'] ?? false) === true;

            if ($isCod && ! $deferred && $mode === CodFundingMode::LegacyUnspecified) {
                throw new BusinessRuleException('COD_FUNDING_MODE_UNSUPPORTED', 'Legacy unspecified funding cannot be used for a new calculation.');
            }

            $provider = $this->provider($parcel['digital_payment_provider'] ?? null);
            $codCents = $this->moneyCents((string) ($parcel['cod_amount'] ?? ''), 'COD_AMOUNT_INVALID');
            $digitalCents = $this->moneyCents((string) ($parcel['digital_cod_amount'] ?? ''), 'COD_AMOUNT_INVALID');
            $cashCents = $this->moneyCents((string) ($parcel['cash_cod_amount'] ?? ''), 'COD_AMOUNT_INVALID');

            if (! $isCod) {
                if ($codCents !== 0 || $mode !== CodFundingMode::None || $provider !== null || $digitalCents !== 0 || $cashCents !== 0) {
                    throw new BusinessRuleException('NON_COD_FUNDING_INVALID', 'Non-COD parcels must use no funding provider and zero COD portions.');
                }

                $breakdowns[$index] = $this->breakdown((int) $index, $mode, null, 0, 0, 0, 0, 0);

                continue;
            }

            if ($deferred) {
                if ($mode !== CodFundingMode::None || $provider !== null || $digitalCents !== 0 || $cashCents !== 0) {
                    throw new BusinessRuleException('DEFERRED_COD_FUNDING_INVALID', 'Deferred-COD parcels cannot include current COD prefunding.');
                }
                $breakdowns[$index] = $this->breakdown((int) $index, $mode, null, $codCents, 0, 0, 0, 0);
                $totals['cod_amount'] += $codCents;

                continue;
            }

            $this->assertFundingShape($mode, $provider, $digitalCents, $cashCents);

            if ($digitalCents + $cashCents !== $codCents) {
                throw new BusinessRuleException('COD_FUNDING_TOTAL_MISMATCH', 'Digital and cash COD portions must equal the COD principal exactly.');
            }

            if ($digitalCents > 0 && ! $settings->digital_cod_prefunding_enabled) {
                throw new BusinessRuleException('DIGITAL_COD_PREFUNDING_DISABLED', 'Digital COD prefunding is disabled for this store.');
            }

            if ($mode === CodFundingMode::Mixed && ! $settings->mixed_cod_funding_enabled) {
                throw new BusinessRuleException('MIXED_COD_FUNDING_DISABLED', 'Mixed COD funding is disabled for this store.');
            }

            $conversionFeeCents = $this->rateFeeCents($digitalCents, $rateHundredths);
            $digitalExpectedCents = $digitalCents + $conversionFeeCents;
            $totalExpectedCents = $digitalExpectedCents + $cashCents;

            $breakdowns[$index] = $this->breakdown(
                (int) $index,
                $mode,
                $provider,
                $codCents,
                $digitalCents,
                $cashCents,
                $rateHundredths,
                $conversionFeeCents,
            );

            $totals['cod_amount'] += $codCents;
            $totals['digital_cod_amount'] += $digitalCents;
            $totals['cash_cod_amount'] += $cashCents;
            $totals['cod_conversion_fee'] += $conversionFeeCents;
            $totals['digital_expected_total'] += $digitalExpectedCents;
            $totals['cash_expected_total'] += $cashCents;
            $totals['total_expected_amount'] += $totalExpectedCents;
        }

        if ($totals['digital_cod_amount'] > $maximumDigitalCents) {
            throw new BusinessRuleException('DIGITAL_COD_MAXIMUM_EXCEEDED', 'The booking exceeds the store maximum for digitally funded COD.');
        }

        return [
            'parcels' => $breakdowns,
            'totals' => array_map(fn (int $cents): string => Money::formatCents($cents), $totals),
        ];
    }

    /**
     * The premium prices the store's risk in fronting its own cash, so it applies to every
     * reimbursement method. The conversion fee prices the store's wallet liquidity instead, so it
     * applies to the digital methods only. Every e-wallet prices the same, which is why callers
     * quoting "the digital total" pass any one of them.
     *
     * @return array{currency: string, principal_amount: string, conversion_enabled: bool, conversion_rate: string, conversion_fee: string, premium_rate: string, premium_fee: string, total_due: string}
     */
    public function calculateDeferredReimbursement(StoreSetting $settings, string $principalAmount, PaymentMethod $method): array
    {
        $principalCents = $this->moneyCents($principalAmount, 'COD_AMOUNT_INVALID');
        $isDigital = in_array($method, PaymentMethod::digital(), true);
        $rateHundredths = $isDigital ? $this->effectiveRateHundredths($settings) : 0;
        $conversionFeeCents = $isDigital ? $this->rateFeeCents($principalCents, $rateHundredths) : 0;
        $premiumRateHundredths = $this->premiumRateHundredths($settings);
        $premiumFeeCents = $this->rateFeeCents($principalCents, $premiumRateHundredths);

        return [
            'currency' => 'PHP',
            'principal_amount' => Money::formatCents($principalCents),
            'conversion_enabled' => (bool) $settings->cod_conversion_enabled,
            'conversion_rate' => Money::formatCents($rateHundredths),
            'conversion_fee' => Money::formatCents($conversionFeeCents),
            'premium_rate' => Money::formatCents($premiumRateHundredths),
            'premium_fee' => Money::formatCents($premiumFeeCents),
            'total_due' => Money::formatCents($principalCents + $conversionFeeCents + $premiumFeeCents),
        ];
    }

    private function premiumRateHundredths(StoreSetting $settings): int
    {
        if (! $settings->deferred_cod_enabled) {
            return 0;
        }

        $rate = $this->moneyCents((string) $settings->deferred_cod_premium_rate, 'DEFERRED_COD_PREMIUM_RATE_INVALID');
        if ($rate > self::MAXIMUM_RATE_HUNDREDTHS) {
            throw new BusinessRuleException('DEFERRED_COD_PREMIUM_RATE_INVALID', 'The Deferred-COD premium rate must be between 0.00 and 10.00 percent.');
        }

        return $rate;
    }

    private function effectiveRateHundredths(StoreSetting $settings): int
    {
        if (! $settings->cod_conversion_enabled) {
            return 0;
        }

        $rate = $this->moneyCents((string) $settings->cod_conversion_rate, 'COD_CONVERSION_RATE_INVALID');
        if ($rate > self::MAXIMUM_RATE_HUNDREDTHS) {
            throw new BusinessRuleException('COD_CONVERSION_RATE_INVALID', 'The enabled COD conversion rate must be between 0.00 and 10.00 percent.');
        }

        return $rate;
    }

    private function moneyCents(string $amount, string $errorCode): int
    {
        try {
            return Money::toCents($amount);
        } catch (InvalidArgumentException) {
            throw new BusinessRuleException($errorCode, 'A pricing amount is not a valid non-negative decimal amount.');
        }
    }

    private function fundingMode(mixed $mode): CodFundingMode
    {
        if ($mode instanceof CodFundingMode) {
            return $mode;
        }

        if (is_string($mode) && ($resolved = CodFundingMode::tryFrom($mode)) !== null) {
            return $resolved;
        }

        throw new BusinessRuleException('COD_FUNDING_MODE_INVALID', 'The COD funding mode is invalid.');
    }

    private function provider(mixed $provider): ?PaymentMethod
    {
        if ($provider === null) {
            return null;
        }

        if (is_string($provider)) {
            $provider = PaymentMethod::tryFrom($provider);
        }

        if ($provider instanceof PaymentMethod && $provider->isDigital()) {
            return $provider;
        }

        throw new BusinessRuleException('DIGITAL_COD_PROVIDER_INVALID', 'Digital COD funding requires an e-wallet.');
    }

    private function assertFundingShape(CodFundingMode $mode, ?PaymentMethod $provider, int $digitalCents, int $cashCents): void
    {
        $valid = match ($mode) {
            CodFundingMode::Cash => $provider === null && $digitalCents === 0 && $cashCents > 0,
            CodFundingMode::Digital => $provider !== null && $digitalCents > 0 && $cashCents === 0,
            CodFundingMode::Mixed => $provider !== null && $digitalCents > 0 && $cashCents > 0,
            CodFundingMode::None, CodFundingMode::LegacyUnspecified => false,
        };

        if (! $valid) {
            throw new BusinessRuleException('COD_FUNDING_PORTIONS_INVALID', 'The COD funding mode, provider, and portions do not match.');
        }
    }

    /**
     * A percentage of an integer-centavo base, rounded UP to the whole peso, where the rate itself is
     * in hundredths of a percent. Fees are whole pesos so that, with whole-peso principals and parcel
     * fees, every amount a shopper is asked to pay has no centavos.
     */
    private function rateFeeCents(int $baseCents, int $rateHundredths): int
    {
        // base x rate is in millionths of a peso: 100 centavos x 10_000 hundredths of a percent.
        return intdiv($baseCents * $rateHundredths + 999_999, 1_000_000) * 100;
    }

    /** @return array{parcel_index: int, cod_amount: string, cod_funding_mode: string, digital_payment_provider: string|null, digital_cod_amount: string, cash_cod_amount: string, cod_conversion_rate: string, cod_conversion_fee: string, digital_expected_total: string, cash_expected_total: string, total_expected_amount: string} */
    private function breakdown(int $index, CodFundingMode $mode, ?PaymentMethod $provider, int $codCents, int $digitalCents, int $cashCents, int $rateHundredths, int $conversionFeeCents): array
    {
        $digitalExpectedCents = $digitalCents + $conversionFeeCents;

        return [
            'parcel_index' => $index,
            'cod_amount' => Money::formatCents($codCents),
            'cod_funding_mode' => $mode->value,
            'digital_payment_provider' => $provider?->value,
            'digital_cod_amount' => Money::formatCents($digitalCents),
            'cash_cod_amount' => Money::formatCents($cashCents),
            'cod_conversion_rate' => Money::formatCents($rateHundredths),
            'cod_conversion_fee' => Money::formatCents($conversionFeeCents),
            'digital_expected_total' => Money::formatCents($digitalExpectedCents),
            'cash_expected_total' => Money::formatCents($cashCents),
            'total_expected_amount' => Money::formatCents($digitalExpectedCents + $cashCents),
        ];
    }
}
