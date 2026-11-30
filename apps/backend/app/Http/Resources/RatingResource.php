<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RatingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_id' => (int) $this->booking_id,
            'score' => (int) $this->score,
            'comment' => $this->comment,
            'shopper' => $this->whenLoaded('shopper', fn () => ['first_name' => $this->shopper->user->first_name, 'last_initial' => mb_substr($this->shopper->user->last_name, 0, 1).'.']),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            /** When the shopper's edit window closes (`created_at` plus the configured edit days). */
            'editable_until' => $this->editableUntil()->toIso8601String(),
        ];
    }
}
