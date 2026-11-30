<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminStoreHourResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            /** ISO weekday, 1 = Monday. */
            'weekday' => (int) $this->weekday,
            'is_closed' => (bool) $this->is_closed,
            /** @var string|null */
            'opens_at' => $this->opens_at,
            /** @var string|null */
            'closes_at' => $this->closes_at,
        ];
    }
}
