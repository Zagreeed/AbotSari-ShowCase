<?php

namespace App\Http\Controllers\Admin;

use App\Enums\StoreApplicationStatus;
use App\Http\Controllers\Admin\Concerns\CountsRows;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminAnalyticsRequest;
use App\Http\Requests\Admin\AdminAnalyticsScopeRequest;
use App\Http\Requests\Admin\AdminPlacesRequest;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Rating;
use App\Models\Store;
use App\Services\Admin\AdminExports;
use App\Services\Admin\NetworkAnalytics;
use App\Services\Geo\PsgcPlaces;
use App\Support\Money;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Every range is a span of Philippine calendar days and every `by_day` / `*_by_day` map is keyed by Manila date. */
class AnalyticsController extends Controller
{
    use CountsRows;

    #[Response(type: 'array{data: array{range: array{from: string, to: string}, accounts: int, active_accounts: int, shoppers: int, new_shoppers: int, shoppers_by_day: array<string, int>, stores: int, active_store_listings: int, approved_stores: int, listed_stores: int, new_stores: int, stores_by_day: array<string, int>, bookings: int, parcels: int, completed_bookings: int, claimed_parcels: int, expired_parcels: int}}')]
    public function overview(AdminAnalyticsRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->overview(...$request->range())]);
    }

    /**
     * Bookings made in the range under the filter bar, against the same-length range just before.
     * `funnel` counts where those bookings stand now; `by_area` is keyed by the scope's child PSGC
     * codes (store ids at barangay level). With no filters the first five fields match the Overview's.
     */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, previous_range: array{from: string, to: string}, total: int, previous_total: int, network_total: int, by_type: array<string, int>, previous_by_type: array<string, int>, by_status: array<string, int>, by_day: array<string, int>, previous_by_day: array<string, int>, by_day_by_type: array<string, array{walk_in: int, pre_scheduled: int, on_demand: int}>, by_weekday_by_type: list<array{weekday: int, walk_in: int, pre_scheduled: int, on_demand: int}>, funnel: array{requested: int, answered: int, accepted: int, paid: int, picked_up: int, not_answered: array{expired: int, waiting: int, other: int}, declined: int, unpaid: array{waiting_payment: int, cancelled: int}, after_paid: array{active: int, not_picked_up: int}}, by_area: array<string, array{bookings: int, previous: int}>, top_stores: list<array{id: int, name: string, barangay: string|null, city: string|null, bookings: int, previous_bookings: int}>}}')]
    public function bookings(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->bookings($request->scope())]);
    }

    /**
     * `capacity` and the status counts cover stores created in the range; `network_capacity`,
     * `near_full_stores` and `busiest` cover every listed store as it is now (busiest by bookings made in the range).
     */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, by_application_status: array<string, int>, by_listing_status: array<string, int>, capacity: array{maximum: int, reserved: int, held: int}, network_capacity: array{maximum: int, reserved: int, held: int}, near_full_stores: int, busiest: list<array{id: int, name: string, barangay: string, city: string, bookings: int}>, average_rating: float|null}}')]
    public function stores(AdminAnalyticsRequest $request): JsonResponse
    {
        [$from, $to] = $request->range();
        $stores = Store::query()->whereBetween('stores.created_at', [$from, $to]);
        $averageRating = Rating::query()->whereIn('store_id', (clone $stores)->select('stores.id'))->avg('score');
        $busiest = Store::query()->listed()->withCount(['bookings' => fn ($bookings) => $bookings->whereBetween('created_at', [$from, $to])])
            ->orderByDesc('bookings_count')->orderBy('id')->limit(5)->get()
            ->filter(fn (Store $store): bool => $store->bookings_count > 0)
            ->map(fn (Store $store): array => ['id' => (int) $store->id, 'name' => $store->name, 'barangay' => $store->barangay, 'city' => $store->city, 'bookings' => (int) $store->bookings_count])
            ->values();

        return response()->json(['data' => [
            'range' => $request->rangeDates(),
            'by_application_status' => self::map(self::countBy($stores, 'application_status')),
            'by_listing_status' => self::map(self::countBy($stores, 'listing_status')),
            'capacity' => NetworkAnalytics::capacity($stores),
            'network_capacity' => NetworkAnalytics::capacity(Store::query()->listed()),
            'near_full_stores' => Store::query()->nearFull()->count(),
            'busiest' => $busiest,
            'average_rating' => $averageRating === null ? null : round((float) $averageRating, 2),
        ]]);
    }

    /**
     * Four kinds of money, never added together: credit sales (what stores paid AbotSari for parcel
     * credits, by confirmation; only the place and store-status filters apply), store fees (what stores
     * earned on paid, completed bookings, by completion), COD paid to couriers (passing through, by
     * payment), and Deferred COD still owed to stores (as of now, whatever the range).
     */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, currency: string, credit_sales: array{total: string, previous_total: string, purchases: int, by_day: array<string, string>, by_day_by_plan: array<string, array<string, string>>, by_plan: list<array{code: string, name: string, purchases: int, total: string}>}, store_fees: array{total: string, service_fee: string, cod_conversion_fee: string, bookings: int, by_day: array<string, string>}, cod_handled: array{total: string, parcels: int, by_day: array<string, string>}, deferred_cod: array{not_yet_due: string, overdue: string, defaulted: string, shoppers_late: int}}}')]
    public function money(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->money($request->scope())]);
    }

    /**
     * The Explore map: the scope, its children (every PSGC child, zero-filled) with their stores and the
     * distinct Online Shoppers who booked there, and at barangay level its stores with their pins.
     * `stores` counts every store in the place; `matching_stores` only those matching the store filter.
     */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, previous_range: array{from: string, to: string}, scope: array{level: string, code: string|null, name: string, path: list<array{level: string, code: string, name: string}>}, child_level: string, totals: array{stores: int, listed_stores: int, matching_stores: int, by_status: array{listed: int, not_listed: int, low_credit: int, near_full: int}, booked_shoppers: int, previous_booked_shoppers: int, credit_sales: string, previous_credit_sales: string, space: array{maximum: int, reserved: int, held: int}}, network: array{stores: int, booked_shoppers: int, credit_sales: string}, children: list<array{code: string, name: string, stores: int, listed_stores: int, matching_stores: int, booked_shoppers: int, previous_booked_shoppers: int, credit_sales: string}>, stores: list<array{id: int, name: string, latitude: float, longitude: float, listed: bool, low_credit: bool, near_full: bool, matches: bool, credits_available: int, bookings: int}>, unplaced_stores: int}}')]
    public function areas(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->areas($request->scope())]);
    }

    /** Parcel space across the matching listed stores as it is now (the range does not apply), and stores by stage. */
    #[Response(type: 'array{data: array{capacity: array{maximum: int, reserved: int, held: int}, bands: array{ninety: int, seventy_five: int, fifty: int, under_fifty: int, unset: int}, stores: list<array{id: int, name: string, barangay: string|null, city: string|null, maximum: int, held: int, reserved: int}>, stages: array{pending_review: int, changes_requested: int, listed: int, not_listed: int}}}')]
    public function space(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->space($request->scope())]);
    }

    /** Ratings left in the range. `average` counts only ratings shoppers can see; `low` is 1 and 2 stars, hidden ones included. */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, total: int, visible: int, hidden: int, average: float|null, by_score: array<string, int>, low: int, most_low: list<array{id: int, name: string, barangay: string|null, city: string|null, listed: bool, low: int, average: float|null}>}}')]
    public function ratings(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->ratings($request->scope())]);
    }

    /**
     * Up to five findings, most important first: near_full, unanswered_on_demand, shoppers_outgrowing_stores,
     * fastest_growing_type, low_credit. Only the figures; the console words them.
     */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, previous_range: array{from: string, to: string}, findings: list<array{key: string, count: int, change_pct: float|null, type: string|null, stores: list<array{id: int, name: string, barangay: string|null, percent: int|null, credits: int|null}>, areas: list<array{code: string, name: string, current: int, previous: int}>, days: array{current: array<string, int>, previous: array<string, int>}}>}}')]
    public function findings(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        $scope = $request->scope();
        $previous = $scope->previous();

        return response()->json(['data' => [
            'range' => $request->rangeDates(),
            'previous_range' => ['from' => $previous->from->timezone('Asia/Manila')->toDateString(), 'to' => $previous->to->timezone('Asia/Manila')->toDateString()],
            'findings' => $analytics->findings($scope),
        ]]);
    }

    /** Places for the Location picker: a name search, or a place's children (the regions with no place), each with its stores on the network. */
    #[Response(type: 'array{data: list<array{level: string, code: string, name: string, path: string, stores: int}>}')]
    public function places(AdminPlacesRequest $request, NetworkAnalytics $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->places(
            $request->filled('search') ? (string) $request->validated('search') : null,
            $request->filled('area') ? (string) $request->validated('level') : null,
            $request->filled('area') ? (string) $request->validated('area') : null,
        )]);
    }

    /** The whole view's tables under the filter bar as an Excel workbook; money sheets are never added together. */
    #[Response(200, 'Excel workbook of the view.', mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', format: 'binary')]
    public function export(AdminAnalyticsScopeRequest $request, NetworkAnalytics $analytics, AdminExports $exports): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'analytics');
        $exports->network($analytics, $request->scope(), $path);

        return response()->download($path, 'analytics-'.$request->validated('from').'-to-'.$request->validated('to').'.xlsx', ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend();
    }

    /** Every region, with approved stores placed in it and the bookings those stores took in the range. */
    #[Response(type: 'array{data: array{range: array{from: string, to: string}, regions: list<array{code: string, name: string, stores: int, listed_stores: int, bookings: int}>, unplaced_stores: int}}')]
    public function regions(AdminAnalyticsRequest $request, PsgcPlaces $places): JsonResponse
    {
        [$from, $to] = $request->range();
        $stores = self::countBy(Store::query()->approved(), 'region_code');
        $listed = self::countBy(Store::query()->listed(), 'region_code');
        $bookings = Booking::query()->join('stores', 'stores.id', '=', 'bookings.store_id')
            ->where('stores.application_status', StoreApplicationStatus::Approved->value)
            ->whereBetween('bookings.created_at', [$from, $to])->whereNotNull('stores.region_code')
            ->groupBy('stores.region_code')->selectRaw('stores.region_code as region_code, COUNT(*) as aggregate')
            ->pluck('aggregate', 'region_code');
        $regions = collect($places->children(null))->map(fn (string $name, string $code): array => [
            'code' => (string) $code,
            'name' => $name,
            'stores' => (int) ($stores[$code] ?? 0),
            'listed_stores' => (int) ($listed[$code] ?? 0),
            'bookings' => (int) ($bookings[$code] ?? 0),
        ])->values();

        return response()->json(['data' => [
            'range' => $request->rangeDates(),
            'regions' => $regions,
            'unplaced_stores' => Store::query()->approved()->whereNull('region_code')->count(),
        ]]);
    }
}
