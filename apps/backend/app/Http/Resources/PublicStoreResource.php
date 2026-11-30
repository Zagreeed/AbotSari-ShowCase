<?php

namespace App\Http\Resources;

use App\Enums\PaymentMethod;
use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Store */
class PublicStoreResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     name: string,
     *     address: string,
     *     barangay: string,
     *     city: string,
     *     latitude: float,
     *     longitude: float,
     *     description: string|null,
     *     distance_km: float|null,
     *     small_parcel_fee: mixed,
     *     medium_parcel_fee: mixed,
     *     payment_methods: mixed,
     *     operating_hours: mixed,
     *     ratings: array{average: float|null, count: int},
     *     has_photo: bool,
     *     is_bookable: bool,
     *     unavailable_reasons: list<string>,
     *     booking_types: list<string>
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'barangay' => $this->barangay,
            'city' => $this->city,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'description' => $this->description,
            'distance_km' => $this->distanceKilometers(),
            'small_parcel_fee' => $this->whenLoaded('settings', fn () => $this->settings?->small_parcel_fee),
            'medium_parcel_fee' => $this->whenLoaded('settings', fn () => $this->settings?->medium_parcel_fee),
            'payment_methods' => $this->whenLoaded('paymentMethods', fn () => $this->paymentMethods->where('is_enabled', true)->pluck('method')->map(fn (PaymentMethod $method): string => $method->value)->values()),
            'cod_options' => $this->when($this->relationLoaded('settings') && $this->relationLoaded('paymentMethods'), fn (): array => (new CodOptionsResource($this->resource))->toArray($request)),
            'operating_hours' => $this->whenLoaded('operatingHours', fn () => $this->operatingHours->sortBy('weekday')->map(fn ($hours): array => [
                'weekday' => (int) $hours->weekday,
                'is_closed' => (bool) $hours->is_closed,
                'opens_at' => $hours->opens_at,
                'closes_at' => $hours->closes_at,
            ])->values()),
            'ratings' => [
                'average' => $this->ratings_avg_score !== null ? round((float) $this->ratings_avg_score, 2) : null,
                'count' => (int) ($this->ratings_count ?? 0),
            ],
            // Fetch the image itself from GET /stores/{store}/photo.
            'has_photo' => (bool) $this->getAttribute('has_photo'),
            'is_bookable' => (bool) $this->getAttribute('is_bookable'),
            'unavailable_reasons' => $this->strings('unavailable_reasons'),
            // Which of walk_in / pre_scheduled / on_demand this store's payment setup serves.
            'booking_types' => $this->strings('booking_types'),
        ];
    }

    private function distanceKilometers(): ?float
    {
        $distance = $this->getAttribute('distance_km');

        return $distance === null ? null : (float) $distance;
    }

    /** @return list<string> */
    private function strings(string $attribute): array
    {
        $reasons = $this->getAttribute($attribute);
        $result = [];
        if (is_array($reasons)) {
            foreach ($reasons as $reason) {
                if (is_string($reason)) {
                    $result[] = $reason;
                }
            }
        }

        return $result;
    }
}
