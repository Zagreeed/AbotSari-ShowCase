<?php

namespace App\Http\Resources;

use App\Models\Device;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Device */
class DeviceResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'platform' => $this->platform,
            'label' => $this->label,
            'last_seen_at' => $this->last_seen_at,
            'revoked_at' => $this->revoked_at,
        ];
    }
}
