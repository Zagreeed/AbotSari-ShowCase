<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminStoreStatusHistoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            /** `application` or `listing`. */
            'type' => (string) $this->status_type,
            /** @var string|null */
            'from' => $this->from_status,
            'to' => (string) $this->to_status,
            /** @var string|null */
            'reason' => $this->reason,
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            'actor' => $this->actor ? ['id' => (int) $this->actor->id, 'name' => $this->actor->name] : null,
        ];
    }
}
