<?php

namespace App\Http\Requests\Admin;

use App\Models\PricingPolicy;
use App\Support\Money;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * A full candidate pricing policy (every field, never a patch), validated against
 * ABOTSARI_PRICING_MODEL.md 4.2. The hard limits are code constants, not policy fields.
 */
class PreviewPricingPolicyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maximumFee = Money::formatCents(PricingPolicy::MAX_FEE_CENTS);
        $maximumRate = Money::formatCents(PricingPolicy::MAX_RATE_HUNDREDTHS);

        return [
            ...array_fill_keys(PricingPolicy::FEE_FIELDS, ['required', 'decimal:0,2', 'min:0.01', "max:{$maximumFee}"]),
            ...array_fill_keys(PricingPolicy::RATE_FIELDS, ['required', 'decimal:0,2', 'min:0', "max:{$maximumRate}"]),
            'welcome_credits' => ['required', 'integer', 'between:0,'.PricingPolicy::MAX_WELCOME_CREDITS],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $cents = fn (string $field): int => Money::toCents((string) $this->input($field));

            foreach (['small_fee', 'medium_fee', 'conversion_rate', 'deferred_premium_rate'] as $prefix) {
                if (! ($cents("{$prefix}_min") <= $cents("{$prefix}_default") && $cents("{$prefix}_default") <= $cents("{$prefix}_max"))) {
                    $validator->errors()->add("{$prefix}_default", "The {$prefix} values must satisfy minimum <= default <= maximum.");
                }
            }
            // Keeps "medium >= small" satisfiable for every store, before and after clamping.
            foreach (['min', 'max', 'default'] as $bound) {
                if ($cents("medium_fee_{$bound}") < $cents("small_fee_{$bound}")) {
                    $validator->errors()->add("medium_fee_{$bound}", "The medium_fee_{$bound} must be at least the small_fee_{$bound}.");
                }
            }
        });
    }

    /** @return array<string, string|int> the candidate with every amount normalized to two decimals */
    public function candidate(): array
    {
        $candidate = ['welcome_credits' => (int) $this->input('welcome_credits')];
        foreach ([...PricingPolicy::FEE_FIELDS, ...PricingPolicy::RATE_FIELDS] as $field) {
            $candidate[$field] = Money::formatCents(Money::toCents((string) $this->input($field)));
        }

        return $candidate;
    }
}
