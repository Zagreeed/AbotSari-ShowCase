<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClaimCredentialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['qr_payload' => $this->encrypted_payload, 'generation' => (int) $this->generation, 'expires_at' => $this->expires_at->toIso8601String()];
    }
}
