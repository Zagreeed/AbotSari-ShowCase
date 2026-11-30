<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** How many stores a candidate policy would clamp, in total and per setting. Nothing is saved. */
class PricingPolicyPreviewResource extends JsonResource
{
    /**
     * @return array{
     *     stores_affected: int,
     *     per_field: array{small_parcel_fee: int, medium_parcel_fee: int, cod_conversion_rate: int, deferred_cod_premium_rate: int}
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'stores_affected' => (int) $this->resource['stores_affected'],
            'per_field' => [
                'small_parcel_fee' => (int) $this->resource['per_field']['small_parcel_fee'],
                'medium_parcel_fee' => (int) $this->resource['per_field']['medium_parcel_fee'],
                'cod_conversion_rate' => (int) $this->resource['per_field']['cod_conversion_rate'],
                'deferred_cod_premium_rate' => (int) $this->resource['per_field']['deferred_cod_premium_rate'],
            ],
        ];
    }
}
