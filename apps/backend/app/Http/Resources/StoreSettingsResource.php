<?php

namespace App\Http\Resources;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/** @mixin Store */
class StoreSettingsResource extends JsonResource
{
    /**
     * @return array{
     *     small_parcel_fee: string,
     *     medium_parcel_fee: string,
     *     max_parcel_capacity: int,
     *     current_parcel_count: int,
     *     reserved_parcel_count: int,
     *     deferred_cod_enabled: bool,
     *     max_deferred_cod_amount: string,
     *     deferred_cod_premium_rate: string,
     *     operating_hours: Collection<int, array{weekday: int, is_closed: bool, opens_at: string|null, closes_at: string|null}>,
     *     payment_methods: Collection<int, array{method: string, is_enabled: bool, account_identifier: string|null, instructions: string|null}>,
     *     setup_completed_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'small_parcel_fee' => $this->settings->small_parcel_fee,
            'medium_parcel_fee' => $this->settings->medium_parcel_fee,
            'max_parcel_capacity' => (int) $this->settings->max_parcel_capacity,
            'current_parcel_count' => (int) $this->settings->current_parcel_count,
            'reserved_parcel_count' => (int) $this->settings->reserved_parcel_count,
            'deferred_cod_enabled' => (bool) $this->settings->deferred_cod_enabled,
            'max_deferred_cod_amount' => $this->settings->max_deferred_cod_amount,
            'deferred_cod_premium_rate' => $this->settings->deferred_cod_premium_rate,
            'digital_cod_prefunding_enabled' => (bool) $this->settings->digital_cod_prefunding_enabled,
            'cod_conversion_enabled' => (bool) $this->settings->cod_conversion_enabled,
            'cod_conversion_rate' => $this->settings->cod_conversion_rate,
            'max_digital_cod_amount' => $this->settings->max_digital_cod_amount,
            'mixed_cod_funding_enabled' => (bool) $this->settings->mixed_cod_funding_enabled,
            'operating_hours' => $this->operatingHours->sortBy('weekday')->map(fn ($hours): array => [
                'weekday' => (int) $hours->weekday,
                'is_closed' => (bool) $hours->is_closed,
                'opens_at' => $hours->opens_at,
                'closes_at' => $hours->closes_at,
            ])->values(),
            'payment_methods' => $this->paymentMethods->sortBy('method.value')->map(fn ($method): array => [
                'method' => $method->method->value,
                'is_enabled' => (bool) $method->is_enabled,
                'account_identifier' => $method->account_identifier,
                'instructions' => $method->instructions,
            ])->values(),
            // Null until the owner opens the store from setup; shoppers cannot find it before then.
            'setup_completed_at' => $this->setup_completed_at?->toIso8601String(),
        ];
    }
}
