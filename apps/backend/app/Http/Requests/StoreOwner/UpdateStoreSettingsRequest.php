<?php

namespace App\Http\Requests\StoreOwner;

use App\Enums\PaymentMethod;
use App\Models\PricingPolicy;
use App\Support\Money;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use InvalidArgumentException;

class UpdateStoreSettingsRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'deferred_cod_enabled' => $this->boolean('deferred_cod_enabled'),
            'digital_cod_prefunding_enabled' => $this->boolean('digital_cod_prefunding_enabled'),
            'cod_conversion_enabled' => $this->boolean('cod_conversion_enabled'),
            'mixed_cod_funding_enabled' => $this->boolean('mixed_cod_funding_enabled'),
        ]);
    }

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    /**
     * Only the fixed hard limits live here, so the published contract states them. The fee and rate
     * ranges come from the Administrator pricing policy in force and are checked in `after()`
     * (a rule built from a runtime value would publish as a bogus constant); the action re-checks
     * them against the version it locks, which closes the race with a concurrent policy save.
     */
    /** Parcel fees are whole pesos, so every booking total is too. */
    public function messages(): array
    {
        return ['multiple_of' => 'Enter a whole peso fee, without centavos.'];
    }

    public function rules(): array
    {
        $maximumFee = Money::formatCents(PricingPolicy::MAX_FEE_CENTS);
        $maximumRate = Money::formatCents(PricingPolicy::MAX_RATE_HUNDREDTHS);

        return [
            'small_parcel_fee' => ['required', 'decimal:0,2', 'multiple_of:1', 'min:0.01', "max:{$maximumFee}"],
            'medium_parcel_fee' => ['required', 'decimal:0,2', 'multiple_of:1', 'min:0.01', "max:{$maximumFee}"],
            'max_parcel_capacity' => ['required', 'integer', 'min:'.config('commercial.capacity.minimum'), 'max:'.config('commercial.capacity.maximum')],
            'deferred_cod_enabled' => ['required', 'boolean'],
            'max_deferred_cod_amount' => ['required', 'decimal:0,2', 'min:0', 'max:'.config('commercial.deferred_cod_maximum')],
            'deferred_cod_premium_rate' => ['required', 'decimal:0,2', 'min:0', "max:{$maximumRate}"],
            'digital_cod_prefunding_enabled' => ['required', 'boolean'],
            'cod_conversion_enabled' => ['required', 'boolean'],
            'cod_conversion_rate' => ['required', 'decimal:0,2', 'min:0', "max:{$maximumRate}"],
            'max_digital_cod_amount' => ['required', 'decimal:0,2', 'min:0', 'max:999999999.99'],
            'mixed_cod_funding_enabled' => ['required', 'boolean'],
            'operating_hours' => ['required', 'array', 'size:7'],
            'operating_hours.*.weekday' => ['required', 'integer', 'between:1,7', 'distinct'],
            'operating_hours.*.is_closed' => ['required', 'boolean'],
            'operating_hours.*.opens_at' => ['nullable', 'date_format:H:i'],
            'operating_hours.*.closes_at' => ['nullable', 'date_format:H:i'],
            // Cash always, plus any e-wallets the owner added; a wallet left out is removed.
            'payment_methods' => ['required', 'array', 'min:1', 'max:'.count(PaymentMethod::cases())],
            'payment_methods.*.method' => ['required', Rule::enum(PaymentMethod::class), 'distinct'],
            'payment_methods.*.is_enabled' => ['required', 'boolean'],
            'payment_methods.*.account_identifier' => ['nullable', 'string', 'max:255'],
            'payment_methods.*.instructions' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $hours = collect($this->input('operating_hours', []));
            if ($hours->pluck('weekday')->sort()->values()->all() !== range(1, 7)) {
                $validator->errors()->add('operating_hours', 'Operating hours must contain each ISO weekday exactly once.');
            }
            foreach ($hours as $index => $hoursForDay) {
                $closed = filter_var($hoursForDay['is_closed'] ?? false, FILTER_VALIDATE_BOOL);
                $opens = $hoursForDay['opens_at'] ?? null;
                $closes = $hoursForDay['closes_at'] ?? null;
                if ($closed && ($opens !== null || $closes !== null)) {
                    $validator->errors()->add("operating_hours.{$index}", 'Closed days cannot include opening or closing times.');
                }
                if (! $closed && (! $opens || ! $closes || $opens >= $closes)) {
                    $validator->errors()->add("operating_hours.{$index}", 'Open days require an opening time before the closing time.');
                }
            }

            $methods = collect($this->input('payment_methods', []));
            if (! $methods->contains(fn (array $method): bool => ($method['method'] ?? null) === PaymentMethod::Cash->value)) {
                $validator->errors()->add('payment_methods', 'Cash settings must be supplied.');
            }
            foreach ($methods as $index => $method) {
                if (in_array($method['method'] ?? null, PaymentMethod::digitalValues(), true)
                    && filter_var($method['is_enabled'] ?? false, FILTER_VALIDATE_BOOL)
                    && blank($method['account_identifier'] ?? null)) {
                    $validator->errors()->add("payment_methods.{$index}.account_identifier", 'Enter the number shoppers pay to.');
                }
            }
            if (! $methods->contains(fn (array $method): bool => filter_var($method['is_enabled'] ?? false, FILTER_VALIDATE_BOOL))) {
                $validator->errors()->add('payment_methods', 'At least one payment method must be enabled.');
            }
            // A premium only makes sense on a facility the store actually offers. `cents()` answers
            // null for a missing or already-invalid field, which must not read as a nonzero rate.
            $policy = PricingPolicy::current();
            $premium = $this->cents($validator, 'deferred_cod_premium_rate');
            if (! $this->boolean('deferred_cod_enabled') && $premium !== null && $premium !== 0) {
                $validator->errors()->add('deferred_cod_premium_rate', 'A Deferred-COD premium requires Deferred COD to be enabled.');
            }
            if ($this->boolean('deferred_cod_enabled')) {
                if ($this->cents($validator, 'max_deferred_cod_amount') === 0) {
                    $validator->errors()->add('max_deferred_cod_amount', 'Deferred COD requires a positive maximum.');
                }
                $this->ensureWithin($validator, 'deferred_cod_premium_rate', $premium, $policy->deferred_premium_rate_min, $policy->deferred_premium_rate_max, 'The Deferred-COD premium', ' percent');
            }
            $digitalEnabled = $this->boolean('digital_cod_prefunding_enabled');
            $conversionEnabled = $this->boolean('cod_conversion_enabled');
            $mixedEnabled = $this->boolean('mixed_cod_funding_enabled');
            $rate = $this->cents($validator, 'cod_conversion_rate');
            $maximum = $this->cents($validator, 'max_digital_cod_amount');
            if ($digitalEnabled && $conversionEnabled) {
                $this->ensureWithin($validator, 'cod_conversion_rate', $rate, $policy->conversion_rate_min, $policy->conversion_rate_max, 'The conversion rate', ' percent');
            }
            if (! $digitalEnabled) {
                if ($conversionEnabled || $mixedEnabled || $rate !== 0 || $maximum !== 0) {
                    $validator->errors()->add('digital_cod_prefunding_enabled', 'Disabled digital COD prefunding requires conversion, maximum, and mixed funding controls to be disabled or zero.');
                }
            } else {
                $digitalAccounts = $methods->filter(fn (array $method): bool => in_array($method['method'] ?? null, PaymentMethod::digitalValues(), true)
                    && filter_var($method['is_enabled'] ?? false, FILTER_VALIDATE_BOOL)
                    && filled($method['account_identifier'] ?? null));
                if ($digitalAccounts->isEmpty()) {
                    $validator->errors()->add('payment_methods', 'Digital COD prefunding requires an enabled e-wallet account identifier.');
                }
                if ($maximum === 0) {
                    $validator->errors()->add('max_digital_cod_amount', 'Digital COD prefunding requires a positive maximum.');
                }
                if ($mixedEnabled && ! $methods->contains(fn (array $method): bool => ($method['method'] ?? null) === 'cash' && filter_var($method['is_enabled'] ?? false, FILTER_VALIDATE_BOOL))) {
                    $validator->errors()->add('payment_methods', 'Mixed COD funding requires cash to be enabled.');
                }
            }

            $small = $this->cents($validator, 'small_parcel_fee');
            $medium = $this->cents($validator, 'medium_parcel_fee');
            $this->ensureWithin($validator, 'small_parcel_fee', $small, $policy->small_fee_min, $policy->small_fee_max, 'The small parcel fee');
            $this->ensureWithin($validator, 'medium_parcel_fee', $medium, $policy->medium_fee_min, $policy->medium_fee_max, 'The medium parcel fee');
            if ($small !== null && $medium !== null && $medium < $small) {
                $validator->errors()->add('medium_parcel_fee', 'The medium parcel fee must be at least the small parcel fee.');
            }
        });
    }

    private function ensureWithin(Validator $validator, string $attribute, ?int $cents, string $minimum, string $maximum, string $label, string $unit = ''): void
    {
        if ($cents !== null && ($cents < Money::toCents($minimum) || $cents > Money::toCents($maximum))) {
            $validator->errors()->add($attribute, "{$label} must be between {$minimum}{$unit} and {$maximum}{$unit}.");
        }
    }

    private function cents(Validator $validator, string $attribute): ?int
    {
        if ($validator->errors()->has($attribute)) {
            return null;
        }

        $amount = $this->input($attribute);
        if (! is_string($amount) && ! is_int($amount) && ! is_float($amount)) {
            return null;
        }
        $value = (string) $amount;
        if (! preg_match('/^\d+(?:\.\d{1,2})?$/', $value)) {
            return null;
        }

        try {
            return Money::toCents($value);
        } catch (InvalidArgumentException) {
            $validator->errors()->add($attribute, 'The amount exceeds the supported monetary range.');

            return null;
        }
    }
}
