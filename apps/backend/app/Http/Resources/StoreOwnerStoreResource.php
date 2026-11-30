<?php

namespace App\Http\Resources;

use App\Models\Store;
use App\Services\StoreDiscoveryService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Store */
class StoreOwnerStoreResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     name: string,
     *     description: string|null,
     *     address: string,
     *     barangay: string,
     *     city: string,
     *     latitude: float,
     *     longitude: float,
     *     application_status: string,
     *     listing_status: string,
     *     has_photo: bool
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'address' => $this->address,
            'barangay' => $this->barangay,
            'city' => $this->city,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'application_status' => $this->application_status->value,
            'listing_status' => $this->listing_status->value,
            'has_photo' => (bool) app(StoreDiscoveryService::class)->approvedPhotos($this->documents())->exists(),
        ];
    }
}
