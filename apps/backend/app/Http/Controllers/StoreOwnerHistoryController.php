<?php

namespace App\Http\Controllers;

use App\Http\Requests\History\TransactionIndexRequest;
use App\Http\Resources\RatingResource;
use App\Http\Resources\TransactionResource;
use App\Models\Booking;
use App\Models\Rating;
use App\Services\Booking\BookingEarnings;
use App\Services\OwnedStoreService;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class StoreOwnerHistoryController extends Controller
{
    public function transactions(TransactionIndexRequest $request, OwnedStoreService $stores): AnonymousResourceCollection
    {
        $store = $stores->approved($request->user());
        $query = Booking::query()->where('store_id', $store->id)->whereIn('status', ['completed', 'cancelled', 'declined', 'expired'])->with(['store:id,name', 'shopper.user', ...BookingEarnings::RELATIONS]);
        $query->when($request->input('status'), fn ($bookings, $status) => $bookings->where('status', $status));
        // History reads by when each booking ended, the same instant TransactionResource serves as `terminal_at`.
        // `from` / `to` are Philippine dates on that instant, the window `/earnings` uses. A completed
        // booking whose service fee isn't confirmed is listed here without `earned`: the total skips it.
        $ended = 'COALESCE(completed_at, cancelled_at, declined_at, expired_at)';
        $query->when($request->input('from'), fn ($bookings, $from) => $bookings->whereRaw("{$ended} >= ?", [CarbonImmutable::parse($from, 'Asia/Manila')->utc()]));
        $query->when($request->input('to'), fn ($bookings, $to) => $bookings->whereRaw("{$ended} < ?", [CarbonImmutable::parse($to, 'Asia/Manila')->addDay()->utc()]));
        $direction = $request->input('sort', 'newest') === 'oldest' ? 'asc' : 'desc';
        $query->orderByRaw("{$ended} {$direction}")->orderBy('id', $direction);

        return TransactionResource::collection($query->paginate($request->integer('per_page', 15))->withQueryString());
    }

    /**
     * `total` is service fees plus kept COD conversion fees (BookingEarnings); both parts are served
     * separately. `days` (only when both `from` and `to` are given) lists every Philippine day of the
     * window, zero days included; `by_method` splits the same total by how each booking was paid.
     * Deferred-COD premiums the shopper repaid are reported beside the total and are never part of it.
     */
    #[Response(type: 'array{data: array{total: string, service_fee_total: string, cod_conversion_fee_total: string, currency: string, completed_transactions: int, completed_bookings: int, completed_parcels: int, from: string|null, to: string|null, days: list<array{date: string, total: string}>, by_method: list<array{method: string, total: string}>, deferred_cod_premium_total: string, deferred_cod_premium_bookings: int}}')]
    public function earnings(TransactionIndexRequest $request, OwnedStoreService $stores): JsonResponse
    {
        $store = $stores->approved($request->user());
        $query = BookingEarnings::paidBookings()->where('store_id', $store->id);
        // `from` / `to` are Philippine calendar dates; `completed_at` is stored in UTC.
        $query->when($request->input('from'), fn ($bookings, $from) => $bookings->where('completed_at', '>=', CarbonImmutable::parse($from, 'Asia/Manila')->utc()));
        $query->when($request->input('to'), fn ($bookings, $to) => $bookings->where('completed_at', '<', CarbonImmutable::parse($to, 'Asia/Manila')->addDay()->utc()));
        $earned = BookingEarnings::summaryOf($query);
        $days = [];
        if ($request->filled(['from', 'to'])) {
            for ($day = CarbonImmutable::parse($request->input('from')); $day->lte(CarbonImmutable::parse($request->input('to'))); $day = $day->addDay()) {
                $days[] = ['date' => $day->toDateString(), 'total' => $earned['days'][$day->toDateString()] ?? '0.00'];
            }
        }
        $methods = array_map(fn (string $method, string $total): array => ['method' => $method, 'total' => $total], array_keys($earned['by_method']), $earned['by_method']);

        $bookingCount = (clone $query)->count();
        $parcelCount = (clone $query)->withCount('parcels')->get()->sum('parcels_count');

        return response()->json(['data' => ['total' => $earned['total'], 'service_fee_total' => $earned['service_fee'], 'cod_conversion_fee_total' => $earned['cod_conversion_fee'], 'currency' => 'PHP', 'completed_transactions' => $bookingCount, 'completed_bookings' => $bookingCount, 'completed_parcels' => $parcelCount, 'from' => $request->input('from'), 'to' => $request->input('to'), 'days' => $days, 'by_method' => $methods, 'deferred_cod_premium_total' => $earned['premium'], 'deferred_cod_premium_bookings' => $earned['premium_bookings']]]);
    }

    public function ratings(TransactionIndexRequest $request, OwnedStoreService $stores): AnonymousResourceCollection
    {
        $store = $stores->approved($request->user());
        $base = Rating::query()->where('store_id', $store->id)->where('is_visible', true);
        $average = $base->avg('score');
        $count = $base->count();
        $paginator = (clone $base)->with('shopper.user:id,first_name,last_name')->latest()->paginate($request->integer('per_page', 15))->withQueryString();

        return RatingResource::collection($paginator)->additional(['meta' => ['aggregate' => ['average' => $average === null ? null : round((float) $average, 2), 'count' => $count]]]);
    }
}
