<?php

namespace App\Services;

use App\Enums\BookingType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\PaymentMethod;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Store;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

final class StoreDiscoveryService
{
    private const MAX_CANDIDATES = 500;

    public function __construct(private StoreEligibilityService $eligibility) {}

    /**
     * @param  array{lat?: numeric, lng?: numeric, radius_km?: numeric, bookable?: bool, payment_method?: string, booking_type?: string, deferred_cod?: bool, cod_amount?: numeric-string, per_page?: int}  $data
     * @param  array<string, mixed>  $queryParameters
     * @return LengthAwarePaginator<int, Store>
     */
    public function search(array $data, string $path, array $queryParameters): LengthAwarePaginator
    {
        $radius = (float) ($data['radius_km'] ?? 5);
        $query = $this->visibleQuery();
        if (filled($data['search'] ?? null)) {
            $query->whereRaw("name LIKE ? ESCAPE '!'", ['%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($data['search'])).'%']);
        }

        if (isset($data['lat'], $data['lng'])) {
            $latDelta = $radius / 111.32;
            $cosine = max(abs(cos(deg2rad((float) $data['lat']))), 0.01);
            $lngDelta = $radius / (111.32 * $cosine);
            $query->whereBetween('latitude', [(float) $data['lat'] - $latDelta, (float) $data['lat'] + $latDelta])
                ->whereBetween('longitude', [(float) $data['lng'] - $lngDelta, (float) $data['lng'] + $lngDelta]);
        }
        if (isset($data['payment_method'])) {
            $query->whereHas('paymentMethods', fn ($paymentMethods) => $paymentMethods->where('method', $data['payment_method'])->where('is_enabled', true));
        }
        if (($data['deferred_cod'] ?? false) === true) {
            $query->whereHas('settings', function ($settings) use ($data): void {
                $settings->where('deferred_cod_enabled', true);
                if (isset($data['cod_amount'])) {
                    $settings->where('max_deferred_cod_amount', '>=', $data['cod_amount']);
                }
            });
        }

        $stores = $query->orderBy('id')->limit(self::MAX_CANDIDATES)->get();
        $this->contextualize($stores, $data);
        if (isset($data['lat'], $data['lng'])) {
            $stores = $stores->filter(fn (Store $store): bool => (float) $store->distance_km <= $radius)
                ->sortBy(fn (Store $store): array => [(float) $store->distance_km, (int) $store->id])->values();
        }
        if (array_key_exists('bookable', $data)) {
            $stores = $stores->filter(fn (Store $store): bool => (bool) $store->is_bookable === $data['bookable'])->values();
        }

        $perPage = (int) ($data['per_page'] ?? 15);
        $page = LengthAwarePaginator::resolveCurrentPage();

        return new LengthAwarePaginator($stores->forPage($page, $perPage), $stores->count(), $perPage, $page, [
            'path' => $path,
            'query' => $queryParameters,
        ]);
    }

    public function findVisible(int $storeId): Store
    {
        return $this->visibleQuery()->findOrFail($storeId);
    }

    /**
     * @param  Collection<int, Store>  $stores
     * @param  array{lat?: numeric, lng?: numeric, payment_method?: string, booking_type?: string, deferred_cod?: bool, cod_amount?: numeric-string, parcel_count?: int}  $data
     */
    public function contextualize(Collection $stores, array $data): void
    {
        $payment = isset($data['payment_method']) ? PaymentMethod::from($data['payment_method']) : null;
        $bookingType = isset($data['booking_type']) ? BookingType::from($data['booking_type']) : null;
        foreach ($stores as $store) {
            if (isset($data['lat'], $data['lng'])) {
                $store->setAttribute('distance_km', round($this->distanceKilometers((float) $data['lat'], (float) $data['lng'], (float) $store->latitude, (float) $store->longitude), 3));
            }
            // StoreDiscoveryRequest validates COD amounts as non-negative decimals with at most two decimal places.
            $result = $this->eligibility->evaluate($store, $payment, $bookingType, ($data['deferred_cod'] ?? false) === true, isset($data['cod_amount']) ? (string) $data['cod_amount'] : null, parcelCount: (int) ($data['parcel_count'] ?? 1));
            $store->setAttribute('is_bookable', $result->isBookable);
            $store->setAttribute('unavailable_reasons', $result->reasons);
            $store->setAttribute('booking_types', $this->eligibility->bookingTypes($store));
        }
    }

    public function distanceKilometers(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $latDelta = deg2rad($lat2 - $lat1);
        $lngDelta = deg2rad($lng2 - $lng1);
        $a = sin($latDelta / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($lngDelta / 2) ** 2;

        return 6371.0088 * 2 * asin(min(1, sqrt($a)));
    }

    /** @return Builder<Store> */
    private function visibleQuery(): Builder
    {
        return Store::query()
            ->where('application_status', StoreApplicationStatus::Approved)
            ->where('listing_status', StoreListingStatus::Active)
            // Hidden until the owner opens the store from setup, so shoppers never meet a half-set-up one.
            ->whereNotNull('setup_completed_at')
            ->whereHas('owner.user', fn ($users) => $users->where('is_active', true))
            ->with(['owner.user', 'settings', 'paymentMethods', 'operatingHours'])
            ->withAvg(['ratings as ratings_avg_score' => fn ($ratings) => $ratings->where('is_visible', true)], 'score')
            ->withCount(['ratings' => fn ($ratings) => $ratings->where('is_visible', true)])
            ->withExists(['documents as has_photo' => fn ($documents) => $this->approvedPhotos($documents)]);
    }

    /**
     * The storefront photo shoppers may see: an approved store_photo document, approved by an
     * administrator during the application or by the approved owner replacing it later. Every
     * other document type (ID, permit, clearance) stays private to the owner and administrators.
     *
     * @template TQuery of \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Eloquent\Relations\Relation
     *
     * @param  TQuery  $documents
     * @return TQuery
     */
    public function approvedPhotos($documents)
    {
        return $documents->where('document_type', DocumentType::StorePhoto)->where('review_status', DocumentReviewStatus::Approved);
    }
}
