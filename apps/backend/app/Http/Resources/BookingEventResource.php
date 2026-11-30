<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingEventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => (int) $this->id, 'type' => $this->event_type, 'from_state' => $this->from_state, 'to_state' => $this->to_state, 'occurred_at' => $this->occurred_at?->toIso8601String()];
    }
}
