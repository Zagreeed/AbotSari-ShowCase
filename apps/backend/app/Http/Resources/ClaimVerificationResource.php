<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClaimVerificationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        /** @var array{is_eligible: bool, blocking_reasons: list<string>} $eligibility */
        $eligibility = $this->getAttribute('release_eligibility') ?? ['is_eligible' => false, 'blocking_reasons' => ['release_eligibility_not_evaluated']];

        return [
            'id' => (int) $this->id,
            'result' => $this->result->value,
            'booking_id' => $this->whenLoaded('parcel', fn () => (int) $this->parcel->booking_id),
            'parcel_id' => (int) $this->parcel_id,
            'parcel_status' => $this->whenLoaded('parcel', fn () => $this->parcel->status->value),
            'verified_at' => $this->verified_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'release_eligibility' => [
                'is_eligible' => (bool) $eligibility['is_eligible'],
                'blocking_reasons' => array_values($eligibility['blocking_reasons']),
            ],
        ];
    }
}
