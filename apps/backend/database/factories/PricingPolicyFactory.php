<?php

namespace Database\Factories;

use App\Models\PricingPolicy;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PricingPolicy> */
class PricingPolicyFactory extends Factory
{
    protected $model = PricingPolicy::class;

    /** Launch values from ABOTSARI_PRICING_MODEL.md 4.1, one version above the one in force. */
    public function definition(): array
    {
        return [
            'version' => fn (): int => (int) PricingPolicy::query()->max('version') + 1,
            'small_fee_min' => '20.00',
            'small_fee_max' => '40.00',
            'small_fee_default' => '20.00',
            'medium_fee_min' => '30.00',
            'medium_fee_max' => '60.00',
            'medium_fee_default' => '30.00',
            'conversion_rate_min' => '0.00',
            'conversion_rate_max' => '5.00',
            'conversion_rate_default' => '2.00',
            'deferred_premium_rate_min' => '0.00',
            'deferred_premium_rate_max' => '5.00',
            'deferred_premium_rate_default' => '3.00',
            'welcome_credits' => 5,
            'reason' => 'Factory policy version',
        ];
    }
}
