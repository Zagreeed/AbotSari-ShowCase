<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminStoreApplicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'barangay' => $this->barangay,
            'city' => $this->city,
            'status' => $this->application_status->value,
            'listing_status' => $this->listing_status->value,
            /** @var string|null */
            'review_reason' => $this->review_reason,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'reviewer' => $this->whenLoaded('reviewer', fn (): ?array => $this->reviewer?->user
                ? ['id' => (int) $this->reviewer->user->id, 'name' => $this->reviewer->user->name] : null),
            'owner' => $this->whenLoaded('owner', fn (): array => [
                'id' => (int) $this->owner->user->id,
                'name' => $this->owner->user->name,
                'email' => $this->owner->user->email,
                /** @var string|null */
                'mobile_number' => $this->owner->user->mobile_number,
            ]),
            /** Most parcels the store will hold, or null before the owner sets it. */
            'parcel_capacity' => $this->whenLoaded('settings', fn (): ?int => $this->settings ? (int) $this->settings->max_parcel_capacity : null),
            'hours' => $this->whenLoaded('operatingHours', fn () => AdminStoreHourResource::collection($this->operatingHours->sortBy('weekday')->values())),
            'documents' => $this->whenLoaded('documents', fn () => AdminStoreDocumentResource::collection($this->documents)),
            'history' => $this->whenLoaded('statusHistories', fn () => AdminStoreStatusHistoryResource::collection($this->statusHistories)),
        ];
    }
}
