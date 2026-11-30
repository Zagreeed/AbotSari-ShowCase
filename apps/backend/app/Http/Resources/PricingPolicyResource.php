<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** The ranges and suggested values a Store Owner's settings are validated against. */
class PricingPolicyResource extends JsonResource
{
    /**
     * @return array{
     *     version: int,
     *     small_fee_min: string,
     *     small_fee_max: string,
     *     small_fee_default: string,
     *     medium_fee_min: string,
     *     medium_fee_max: string,
     *     medium_fee_default: string,
     *     conversion_rate_min: string,
     *     conversion_rate_max: string,
     *     conversion_rate_default: string,
     *     deferred_premium_rate_min: string,
     *     deferred_premium_rate_max: string,
     *     deferred_premium_rate_default: string
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'version' => (int) $this->version,
            'small_fee_min' => $this->small_fee_min,
            'small_fee_max' => $this->small_fee_max,
            'small_fee_default' => $this->small_fee_default,
            'medium_fee_min' => $this->medium_fee_min,
            'medium_fee_max' => $this->medium_fee_max,
            'medium_fee_default' => $this->medium_fee_default,
            'conversion_rate_min' => $this->conversion_rate_min,
            'conversion_rate_max' => $this->conversion_rate_max,
            'conversion_rate_default' => $this->conversion_rate_default,
            'deferred_premium_rate_min' => $this->deferred_premium_rate_min,
            'deferred_premium_rate_max' => $this->deferred_premium_rate_max,
            'deferred_premium_rate_default' => $this->deferred_premium_rate_default,
        ];
    }
}
