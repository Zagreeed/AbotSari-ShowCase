<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminRatingResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     booking_id: int,
     *     store: array{id: int, name: string},
     *     shopper_id: int,
     *     score: int,
     *     comment: string|null,
     *     is_visible: bool,
     *     created_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_id' => (int) $this->booking_id,
            'store' => ['id' => (int) $this->store->id, 'name' => $this->store->name],
            'shopper_id' => (int) $this->shopper->user_id,
            'score' => (int) $this->score,
            'comment' => $this->comment,
            'is_visible' => (bool) $this->is_visible,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
