<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ShopperOperationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'status' => (string) $this->resource['status'],
            'booking_id' => isset($this->resource['booking_id']) ? (int) $this->resource['booking_id'] : null,
            'payment_reference_id' => isset($this->resource['payment_reference_id']) ? (int) $this->resource['payment_reference_id'] : null,
        ];
    }

    public function withResponse(Request $request, $response): void
    {
        $response->headers->set('Cache-Control', 'private, no-store');
    }
}
