<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CreditPlanResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => (int) $this->id, 'code' => $this->code, 'name' => $this->name, 'parcel_credits' => (int) $this->parcel_credits, 'price' => $this->price, 'currency' => $this->currency, 'is_active' => (bool) $this->is_active, 'created_at' => $this->created_at?->toIso8601String(), 'updated_at' => $this->updated_at?->toIso8601String()];
    }
}
