<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminBookingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_type' => $this->booking_type->value,
            'status' => $this->status->value,
            'store' => ['id' => (int) $this->store->id, 'name' => $this->store->name],
            'shopper_id' => (int) $this->shopper->user_id,
            'service_fee' => $this->service_fee,
            'currency' => $this->currency,
            'payment_method' => $this->payment_method->value,
            'payment_status' => $this->payment_status->value,
            'parcel_count' => (int) ($this->parcels_count ?? $this->parcels->count()),
            'cod_parcel_count' => (int) ($this->cod_parcels_count ?? $this->parcels->where('is_cod', true)->count()),
            'created_at' => $this->created_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
        ];
    }
}
