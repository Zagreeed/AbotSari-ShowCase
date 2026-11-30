<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminPricingPolicyResource extends JsonResource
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
     *     deferred_premium_rate_default: string,
     *     welcome_credits: int,
     *     reason: string,
     *     actor_user_id: int|null,
     *     actor_name: string|null,
     *     stores_adjusted: int,
     *     created_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            ...(new PricingPolicyResource($this->resource))->toArray($request),
            'welcome_credits' => (int) $this->welcome_credits,
            'reason' => $this->reason,
            'actor_user_id' => $this->actor_user_id === null ? null : (int) $this->actor_user_id,
            // Null when the version came from a migration or seed rather than an administrator.
            'actor_name' => $this->actor_user_id === null ? null : $this->actor?->name,
            'stores_adjusted' => (int) $this->stores_adjusted,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
