<?php

namespace App\Http\Resources;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Store */
class StoreAvailabilityResource extends JsonResource
{
    /** @return array{store_id: int, is_bookable: bool, unavailable_reasons: list<string>} */
    public function toArray(Request $request): array
    {
        return [
            'store_id' => (int) $this->id,
            'is_bookable' => (bool) $this->getAttribute('is_bookable'),
            'unavailable_reasons' => $this->unavailableReasons(),
            'cod_options' => $this->when($this->relationLoaded('settings') && $this->relationLoaded('paymentMethods'), fn (): array => (new CodOptionsResource($this->resource))->toArray($request)),
        ];
    }

    /** @return list<string> */
    private function unavailableReasons(): array
    {
        $reasons = $this->getAttribute('unavailable_reasons');
        $result = [];
        if (is_array($reasons)) {
            foreach ($reasons as $reason) {
                if (is_string($reason)) {
                    $result[] = $reason;
                }
            }
        }

        return $result;
    }
}
