<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Load through `Store::forAdmin()` so the counts, credit balance and rating average are present. */
class AdminStoreResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $reserved = (int) ($this->settings?->reserved_parcel_count ?? 0);
        $balance = (int) ($this->credit_balance ?? 0);

        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'barangay' => $this->barangay,
            'city' => $this->city,
            'application_status' => $this->application_status->value,
            'listing_status' => $this->listing_status->value,
            'owner' => $this->whenLoaded('owner', fn (): array => [
                'id' => (int) $this->owner->user->id,
                'name' => $this->owner->user->name,
                'email' => $this->owner->user->email,
                /** @var string|null */
                'mobile_number' => $this->owner->user->mobile_number,
                'is_active' => (bool) $this->owner->user->is_active,
            ]),
            /** Null until the owner finishes store setup. */
            'capacity' => $this->whenLoaded('settings', fn (): ?array => $this->settings === null ? null : [
                'maximum' => (int) $this->settings->max_parcel_capacity,
                'reserved' => (int) $reserved,
                'held' => (int) $this->settings->current_parcel_count,
            ]),
            /** The ledger balance, the credits reserved by accepted bookings, and what is free for new parcels. */
            'credits' => [
                'balance' => $balance,
                'reserved' => $reserved,
                /** @var int */
                'available' => (int) max($balance - $reserved, 0),
            ],
            'bookings_count' => isset($this->bookings_count) ? (int) $this->bookings_count : null,
            'ratings_count' => isset($this->ratings_count) ? (int) $this->ratings_count : null,
            /** Average of the ratings shoppers can see, or null when there are none. */
            'ratings_avg' => $this->ratings_avg === null ? null : round((float) $this->ratings_avg, 1),
            'created_at' => $this->created_at?->toIso8601String(),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'status_history' => AdminStoreStatusHistoryResource::collection($this->whenLoaded('statusHistories')),
        ];
    }
}
