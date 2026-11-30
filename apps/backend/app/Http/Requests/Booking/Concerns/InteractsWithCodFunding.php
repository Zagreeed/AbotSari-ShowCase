<?php

namespace App\Http\Requests\Booking\Concerns;

use App\Enums\BookingType;
use App\Enums\CodFundingMode;
use App\Enums\PaymentMethod;
use App\Support\Money;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use InvalidArgumentException;

trait InteractsWithCodFunding
{
    /** @param array<int, array<string, mixed>> $parcels */
    protected function normalizeCodFunding(array $parcels): array
    {
        foreach ($parcels as &$parcel) {
            if (! is_array($parcel) || ! is_array($parcel['cod_funding'] ?? null)) {
                continue;
            }
            foreach (['mode', 'digital_payment_provider'] as $key) {
                if (is_string($parcel['cod_funding'][$key] ?? null)) {
                    $parcel['cod_funding'][$key] = strtolower(trim($parcel['cod_funding'][$key]));
                }
            }
        }
        unset($parcel);

        return $parcels;
    }

    /**
     * The booking-level service fee uses one unsplit method. On-Demand restricts it to a digital
     * one: the shopper is already away from home when they book, so no cash can reach the counter
     * before the 30-minute activation deadline elapses.
     *
     * Unless every COD parcel is Deferred. Then nothing is owed before activation at all, and the
     * fee is collected in cash at the counter with the reimbursement — so cash is not merely
     * allowed there, it is the only method, mirroring `StoreEligibilityService::evaluate()`.
     *
     * Pre-Scheduled is digital with no exception: it is requested remotely and the shopper does not
     * control when acceptance opens the 30-minute window. Only Walk-In keeps cash.
     *
     * This is a runtime rule rather than a `rules()` entry because the schema generator would
     * otherwise publish the narrowed enum for every booking type, not just the remote ones.
     */
    protected function validateServiceFeeMethod(Validator $validator): void
    {
        $type = $this->input('booking_type');
        if ($type !== BookingType::OnDemand->value && $type !== BookingType::PreScheduled->value) {
            return;
        }
        $method = $this->input('service_fee_payment_method');
        if ($type === BookingType::PreScheduled->value) {
            if (! in_array($method, PaymentMethod::digitalValues(), true)) {
                $validator->errors()->add('service_fee_payment_method', 'Pre-Scheduled bookings are paid online because you are not at the store when it accepts.');
            }

            return;
        }
        if ($this->everyCodParcelDeferred()) {
            if ($method !== PaymentMethod::Cash->value) {
                $validator->errors()->add('service_fee_payment_method', 'A Deferred-COD booking pays its service fee in cash at the store when you claim.');
            }

            return;
        }
        if (! in_array($method, PaymentMethod::digitalValues(), true)) {
            $validator->errors()->add('service_fee_payment_method', 'On-Demand bookings are paid online because the shopper is away from the store.');
        }
    }

    /** At least one COD parcel, and every one of them Deferred. */
    protected function everyCodParcelDeferred(): bool
    {
        $cod = array_filter((array) $this->input('parcels', []), fn ($parcel): bool => is_array($parcel) && ($parcel['is_cod'] ?? null) === true);

        return $cod !== [] && ! array_filter($cod, fn (array $parcel): bool => ($parcel['deferred_cod_requested'] ?? false) !== true);
    }

    /** Amounts are whole pesos, so every total a shopper pays has no centavos. */
    public function messages(): array
    {
        return ['multiple_of' => 'Enter a whole peso amount, without centavos.'];
    }

    /** @return array<string, array<int, mixed>> */
    protected function codFundingRules(): array
    {
        return [
            'parcels.*.cod_funding' => ['nullable', 'array'],
            'parcels.*.cod_funding.mode' => ['required_with:parcels.*.cod_funding', 'string', 'in:cash,digital,mixed'],
            'parcels.*.cod_funding.digital_payment_provider' => ['nullable', 'string', Rule::in(PaymentMethod::digitalValues())],
            'parcels.*.cod_funding.digital_cod_amount' => ['nullable', 'decimal:0,2', 'multiple_of:1', 'min:0', 'max:999999999.99'],
            'parcels.*.cod_funding.cash_cod_amount' => ['nullable', 'decimal:0,2', 'multiple_of:1', 'min:0', 'max:999999999.99'],
        ];
    }

    protected function validateCodFunding(Validator $validator, int|string $index, array $parcel): void
    {
        $funding = $parcel['cod_funding'] ?? null;
        $isCod = ($parcel['is_cod'] ?? null) === true;
        $deferred = ($parcel['deferred_cod_requested'] ?? false) === true;
        $onDemand = $this->input('booking_type') === BookingType::OnDemand->value;

        if ($deferred && (! $isCod || ! $onDemand)) {
            $validator->errors()->add("parcels.{$index}.deferred_cod_requested", 'Deferred COD requires an on-demand COD parcel.');
        }

        if (! $isCod || $deferred) {
            if ($funding !== null) {
                $validator->errors()->add("parcels.{$index}.cod_funding", $deferred
                    ? 'Deferred-COD parcels cannot be prefunded.'
                    : 'Non-COD parcels cannot include COD funding.');
            }

            return;
        }
        if (! is_array($funding)) {
            $validator->errors()->add("parcels.{$index}.cod_funding", 'COD funding is required for a non-deferred COD parcel.');

            return;
        }
        $mode = $funding['mode'] ?? null;
        if ($onDemand && in_array($mode, [CodFundingMode::Cash->value, CodFundingMode::Mixed->value], true)) {
            $validator->errors()->add("parcels.{$index}.cod_funding.mode", 'On-Demand COD is funded online or through Deferred COD.');

            return;
        }
        if ($this->input('booking_type') === BookingType::PreScheduled->value && in_array($mode, [CodFundingMode::Cash->value, CodFundingMode::Mixed->value], true)) {
            $validator->errors()->add("parcels.{$index}.cod_funding.mode", 'Pre-Scheduled COD is funded online.');

            return;
        }
        $provider = $funding['digital_payment_provider'] ?? null;
        $digital = $this->fundingCents($funding['digital_cod_amount'] ?? null);
        $cash = $this->fundingCents($funding['cash_cod_amount'] ?? null);
        $principal = $this->fundingCents($parcel['cod_amount'] ?? null);
        if ($digital === null || $cash === null || $principal === null) {
            return;
        }
        $valid = match ($mode) {
            CodFundingMode::Cash->value => $provider === null && ! array_key_exists('digital_cod_amount', $funding) && ! array_key_exists('cash_cod_amount', $funding),
            CodFundingMode::Digital->value => in_array($provider, PaymentMethod::digitalValues(), true) && ! array_key_exists('digital_cod_amount', $funding) && ! array_key_exists('cash_cod_amount', $funding),
            CodFundingMode::Mixed->value => in_array($provider, PaymentMethod::digitalValues(), true) && $digital > 0 && $cash > 0 && $digital + $cash === $principal,
            default => false,
        };
        if (! $valid) {
            $validator->errors()->add("parcels.{$index}.cod_funding", 'COD funding portions must match the COD principal exactly.');
        }
    }

    /** @return array{cod_funding_mode: CodFundingMode, digital_payment_provider: PaymentMethod|null, digital_cod_amount: string, cash_cod_amount: string} */
    protected function canonicalFunding(array $parcel): array
    {
        if (! $parcel['is_cod'] || ($parcel['deferred_cod_requested'] ?? false)) {
            return ['cod_funding_mode' => CodFundingMode::None, 'digital_payment_provider' => null, 'digital_cod_amount' => '0.00', 'cash_cod_amount' => '0.00'];
        }
        $funding = $parcel['cod_funding'];
        $principal = Money::formatCents(Money::toCents((string) $parcel['cod_amount']));
        $mode = CodFundingMode::from($funding['mode']);

        return match ($mode) {
            CodFundingMode::Cash => ['cod_funding_mode' => $mode, 'digital_payment_provider' => null, 'digital_cod_amount' => '0.00', 'cash_cod_amount' => $principal],
            CodFundingMode::Digital => ['cod_funding_mode' => $mode, 'digital_payment_provider' => PaymentMethod::from($funding['digital_payment_provider']), 'digital_cod_amount' => $principal, 'cash_cod_amount' => '0.00'],
            CodFundingMode::Mixed => ['cod_funding_mode' => $mode, 'digital_payment_provider' => PaymentMethod::from($funding['digital_payment_provider']), 'digital_cod_amount' => Money::formatCents(Money::toCents((string) $funding['digital_cod_amount'])), 'cash_cod_amount' => Money::formatCents(Money::toCents((string) $funding['cash_cod_amount']))],
            default => throw new InvalidArgumentException('Unsupported COD funding mode.'),
        };
    }

    private function fundingCents(mixed $value): ?int
    {
        if (! is_string($value) && ! is_int($value)) {
            return null;
        }
        try {
            return Money::toCents((string) $value);
        } catch (InvalidArgumentException) {
            return null;
        }
    }
}
