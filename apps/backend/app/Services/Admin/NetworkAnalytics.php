<?php

namespace App\Services\Admin;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Admin\Concerns\CountsRows;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\Booking\BookingEarnings;
use App\Services\Geo\PsgcPlaces;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * The Analytics page's figures under one AnalyticsScope. Every day is a Manila day. Money is kept apart
 * by kind (credit sales, store fees, COD passing through, Deferred COD owed) and never summed.
 */
final class NetworkAnalytics
{
    use CountsRows;

    /** Fullness bands, as a percent of parcel space held or reserved. */
    public const BANDS = ['ninety' => 90, 'seventy_five' => 75, 'fifty' => 50, 'under_fifty' => 0];

    // ponytail: untuned finding thresholds; tune once the network has real volume.
    private const UNANSWERED_MIN = 3;

    private const OUTGROWING_MIN_SHOPPERS = 10;

    private const OUTGROWING_MIN_GROWTH = 25;

    private const TYPE_MIN_PREVIOUS = 10;

    private const TYPE_MIN_GROWTH = 10;

    public function __construct(private readonly PsgcPlaces $places) {}

    /** The scope, its children on the map with their figures, and at barangay level its stores. */
    public function areas(AnalyticsScope $scope): array
    {
        $previous = $scope->previous();
        $column = $scope->childColumn();
        $children = [];
        if ($column !== null) {
            $stores = self::grouped($scope->stores(false), "stores.{$column}");
            $listed = self::grouped($scope->stores(false)->listed(), "stores.{$column}");
            $matching = self::grouped($scope->stores(), "stores.{$column}");
            $shoppers = self::grouped(self::withStores($scope->bookings()), "stores.{$column}", 'COUNT(DISTINCT bookings.shopper_profile_id)');
            $before = self::grouped(self::withStores($previous->bookings()), "stores.{$column}", 'COUNT(DISTINCT bookings.shopper_profile_id)');
            $sales = self::grouped(self::withStores(self::sales($scope, true), 'store_credit_purchases'), "stores.{$column}", 'ROUND(SUM(store_credit_purchases.amount), 2)');
            foreach ($this->places->children($scope->area) as $code => $name) {
                $children[] = [
                    'code' => (string) $code,
                    'name' => $name,
                    'stores' => (int) ($stores[$code] ?? 0),
                    'listed_stores' => (int) ($listed[$code] ?? 0),
                    'matching_stores' => (int) ($matching[$code] ?? 0),
                    'booked_shoppers' => (int) ($shoppers[$code] ?? 0),
                    'previous_booked_shoppers' => (int) ($before[$code] ?? 0),
                    'credit_sales' => Money::formatCents(self::cents($sales[$code] ?? 0)),
                ];
            }
        }
        $total = $scope->stores(false)->count();
        $listedTotal = $scope->stores(false)->listed()->count();

        return [
            'range' => self::dates($scope),
            'previous_range' => self::dates($previous),
            'scope' => $this->scopeInfo($scope),
            'child_level' => $scope->childLevel(),
            'totals' => [
                'stores' => $total,
                'listed_stores' => $listedTotal,
                'matching_stores' => $scope->stores()->count(),
                'by_status' => [
                    'listed' => $listedTotal,
                    'not_listed' => $total - $listedTotal,
                    'low_credit' => $scope->stores(false)->lowCredit()->count(),
                    'near_full' => $scope->stores(false)->nearFull()->count(),
                ],
                'booked_shoppers' => self::bookedShoppers($scope),
                'previous_booked_shoppers' => self::bookedShoppers($previous),
                'credit_sales' => Money::formatCents(self::cents(self::sales($scope, true)->sum('store_credit_purchases.amount'))),
                'previous_credit_sales' => Money::formatCents(self::cents(self::sales($previous, true)->sum('store_credit_purchases.amount'))),
                'space' => self::capacity($scope->stores()->listed()),
            ],
            'network' => [
                'stores' => $scope->network()->stores()->count(),
                'booked_shoppers' => self::bookedShoppers($scope->network()),
                'credit_sales' => Money::formatCents(self::cents(self::sales($scope->network(), true)->sum('store_credit_purchases.amount'))),
            ],
            'children' => $children,
            'stores' => $column === null ? $this->storePoints($scope) : [],
            'unplaced_stores' => $column === null ? 0 : $scope->stores(false)->whereNull("stores.{$column}")->count(),
        ];
    }

    /** Network-wide account, store, booking and parcel counts for a span: the Overview's figures. */
    public function overview(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $bookings = Booking::query()->whereBetween('created_at', [$from, $to]);
        $parcels = fn (string $status) => Parcel::query()->where('status', $status)->whereHas('booking', fn ($booking) => $booking->whereBetween('created_at', [$from, $to]))->count();
        $shoppers = User::query()->where('role', UserRole::Shopper->value);
        $approved = Store::query()->approved();
        $newStores = (clone $approved)->whereBetween('reviewed_at', [$from, $to]);
        $newShoppers = (clone $shoppers)->whereBetween('created_at', [$from, $to]);

        return [
            'range' => ['from' => $from->timezone('Asia/Manila')->toDateString(), 'to' => $to->timezone('Asia/Manila')->toDateString()],
            'accounts' => User::query()->count(),
            'active_accounts' => User::query()->where('is_active', true)->count(),
            'shoppers' => (clone $shoppers)->count(),
            'new_shoppers' => (clone $newShoppers)->count(),
            'shoppers_by_day' => self::countByDay($newShoppers, 'created_at'),
            'stores' => Store::query()->count(),
            'active_store_listings' => Store::query()->where('listing_status', StoreListingStatus::Active->value)->count(),
            'approved_stores' => (clone $approved)->count(),
            'listed_stores' => Store::query()->listed()->count(),
            'new_stores' => (clone $newStores)->count(),
            'stores_by_day' => self::countByDay($newStores, 'reviewed_at'),
            'bookings' => (clone $bookings)->count(),
            'parcels' => Parcel::query()->whereHas('booking', fn ($booking) => $booking->whereBetween('created_at', [$from, $to]))->count(),
            'completed_bookings' => (clone $bookings)->where('status', BookingStatus::Completed->value)->count(),
            'claimed_parcels' => $parcels('claimed'),
            'expired_parcels' => $parcels('expired'),
        ];
    }

    /** @return array<int, list<int>> ISO weekday (1 is Monday) => 24 counts of bookings requested in each Manila hour */
    public function bookingHours(AnalyticsScope $scope): array
    {
        $grid = array_fill(1, 7, array_fill(0, 24, 0));
        foreach ($scope->bookings()->toBase()->get(['bookings.created_at']) as $row) {
            $at = now()->parse($row->created_at, 'UTC')->timezone('Asia/Manila');
            $grid[$at->isoWeekday()][$at->hour]++;
        }

        return $grid;
    }

    /**
     * Every store under the scope, busiest first: bookings now and before, completed bookings, the
     * visible rating average, and parcel space and credits as they stand now.
     *
     * @return list<array{id: int, name: string, barangay: string|null, city: string|null, listed: bool, low_credit: bool, near_full: bool, bookings: int, previous_bookings: int, completed: int, rating: float|null, ratings: int, maximum: int, used: int, credits: int}>
     */
    public function storeLeague(AnalyticsScope $scope): array
    {
        $ids = fn (Builder $stores): array => array_flip($stores->pluck('stores.id')->map(fn ($id): int => (int) $id)->all());
        $listed = $ids($scope->stores()->listed());
        $low = $ids($scope->stores()->lowCredit());
        $full = $ids($scope->stores()->nearFull());
        $bookings = self::grouped($scope->bookings(), 'bookings.store_id');
        $before = self::grouped($scope->previous()->bookings(), 'bookings.store_id');
        $completed = self::grouped($scope->bookings()->where('bookings.status', BookingStatus::Completed->value), 'bookings.store_id');
        $visible = Rating::query()->where('ratings.is_visible', true)->whereBetween('ratings.created_at', [$scope->from, $scope->to]);
        $averages = self::grouped($visible, 'ratings.store_id', 'AVG(ratings.score)');
        $ratings = self::grouped($visible, 'ratings.store_id');

        // ponytail: every store in the scope, unpaged; the report pages the rows, cap it past a few thousand stores.
        return $scope->stores()->with('settings')->withSum('creditLedgerEntries as credit_balance', 'delta')->get()
            ->map(fn (Store $store): array => [
                'id' => (int) $store->id,
                'name' => $store->name,
                'barangay' => $store->barangay,
                'city' => $store->city,
                'listed' => isset($listed[$store->id]),
                'low_credit' => isset($low[$store->id]),
                'near_full' => isset($full[$store->id]),
                'bookings' => (int) ($bookings[$store->id] ?? 0),
                'previous_bookings' => (int) ($before[$store->id] ?? 0),
                'completed' => (int) ($completed[$store->id] ?? 0),
                'rating' => isset($averages[$store->id]) ? round((float) $averages[$store->id], 2) : null,
                'ratings' => (int) ($ratings[$store->id] ?? 0),
                'maximum' => (int) ($store->settings?->max_parcel_capacity ?? 0),
                'used' => (int) ($store->settings?->current_parcel_count ?? 0) + (int) ($store->settings?->reserved_parcel_count ?? 0),
                'credits' => max(0, (int) $store->credit_balance - (int) ($store->settings?->reserved_parcel_count ?? 0)),
            ])
            ->sort(fn (array $a, array $b): int => $b['bookings'] <=> $a['bookings'] ?: strcmp($a['name'], $b['name']))
            ->values()->all();
    }

    /** Bookings made in the range: by day and type, the funnel, weekdays, and the same against the previous range. */
    public function bookings(AnalyticsScope $scope): array
    {
        $previous = $scope->previous();
        // ponytail: one row per booking in the range comes into PHP so Manila days and weekdays bucket the
        // same on SQLite, MySQL and TiDB; a driver-specific SQL day expression past a few hundred thousand a year.
        $rows = $scope->bookings()->toBase()->get(['bookings.created_at', 'bookings.booking_type', 'bookings.status']);
        $before = $previous->bookings()->toBase()->get(['bookings.created_at', 'bookings.booking_type']);
        $types = array_column(BookingType::cases(), 'value');
        $byDayByType = [];
        $weekdays = array_fill(1, 7, array_fill_keys($types, 0));
        foreach ($rows as $row) {
            $at = now()->parse($row->created_at, 'UTC')->timezone('Asia/Manila');
            $day = $at->toDateString();
            $byDayByType[$day] ??= array_fill_keys($types, 0);
            $byDayByType[$day][$row->booking_type]++;
            $weekdays[$at->isoWeekday()][$row->booking_type]++;
        }
        ksort($byDayByType);
        $column = $scope->childColumn();
        [$byArea, $byAreaBefore] = $column === null
            ? [self::grouped($scope->bookings(), 'bookings.store_id'), self::grouped($previous->bookings(), 'bookings.store_id')]
            : [self::grouped(self::withStores($scope->bookings()), "stores.{$column}"), self::grouped(self::withStores($previous->bookings()), "stores.{$column}")];
        $areas = [];
        foreach (array_unique([...array_keys($byArea), ...array_keys($byAreaBefore)]) as $key) {
            $areas[(string) $key] = ['bookings' => (int) ($byArea[$key] ?? 0), 'previous' => (int) ($byAreaBefore[$key] ?? 0)];
        }

        return [
            'range' => self::dates($scope),
            'previous_range' => self::dates($previous),
            'total' => $rows->count(),
            'previous_total' => $before->count(),
            'network_total' => $scope->network()->bookings()->count(),
            'by_type' => self::map($rows->countBy('booking_type')->all()),
            'previous_by_type' => self::map($before->countBy('booking_type')->all()),
            'by_status' => self::map($rows->countBy('status')->all()),
            'by_day' => self::byDay($rows),
            'previous_by_day' => self::byDay($before),
            'by_day_by_type' => self::map($byDayByType),
            'by_weekday_by_type' => array_map(fn (int $day, array $counts): array => ['weekday' => $day, ...$counts], array_keys($weekdays), $weekdays),
            'funnel' => self::funnel($scope->bookings()),
            'by_area' => self::map($areas),
            'top_stores' => $this->topStores($scope, $previous),
        ];
    }

    /**
     * Four kinds of money, each its own figure: credit sales (AbotSari's revenue, by confirmation; only
     * the place and store filters apply), store fees (the stores' income on paid, completed bookings),
     * COD paid to couriers (passing through, by payment time), and the Deferred COD principal still owed
     * to stores, as of now.
     */
    public function money(AnalyticsScope $scope): array
    {
        [$from, $to] = [$scope->from, $scope->to];
        $sales = 0;
        $byDay = [];
        $byDayByPlan = [];
        $plans = [];
        foreach (self::sales($scope)->orderBy('store_credit_purchases.confirmed_at')->get(['store_credit_purchases.amount', 'store_credit_purchases.confirmed_at', 'store_credit_purchases.plan_code', 'store_credit_purchases.plan_name']) as $purchase) {
            $cents = Money::toCents((string) $purchase->amount);
            $day = $purchase->confirmed_at->timezone('Asia/Manila')->toDateString();
            $sales += $cents;
            $byDay[$day] = ($byDay[$day] ?? 0) + $cents;
            $byDayByPlan[$day][$purchase->plan_code] = ($byDayByPlan[$day][$purchase->plan_code] ?? 0) + $cents;
            $plans[$purchase->plan_code] ??= ['code' => $purchase->plan_code, 'name' => $purchase->plan_name, 'purchases' => 0, 'cents' => 0];
            $plans[$purchase->plan_code]['purchases']++;
            $plans[$purchase->plan_code]['cents'] += $cents;
            $plans[$purchase->plan_code]['name'] = $purchase->plan_name;
        }
        ksort($byDay);
        usort($plans, fn (array $a, array $b): int => $b['cents'] <=> $a['cents'] ?: strcmp($a['code'], $b['code']));
        $paid = $scope->filterBookings(BookingEarnings::paidBookings()->whereBetween('bookings.completed_at', [$from, $to]));
        $fees = BookingEarnings::summaryOf($paid);
        ksort($fees['days']);
        $cod = 0;
        $codByDay = [];
        // Every courier payment by when it was made: `paid_at` stays when a payment is later refused or
        // reversed, so a past day's figure never changes. Legacy grandfathered COD has no payment time.
        $settlements = CourierSettlement::query()->whereNotNull('paid_at')->whereBetween('paid_at', [$from, $to]);
        $this->forScopedParcels($settlements, 'courier_settlements.parcel_id', $scope);
        $settlements = $settlements->get(['effective_cod_amount', 'paid_at']);
        foreach ($settlements as $settlement) {
            $cents = Money::toCents((string) ($settlement->effective_cod_amount ?? '0.00'));
            $day = $settlement->paid_at->timezone('Asia/Manila')->toDateString();
            $cod += $cents;
            $codByDay[$day] = ($codByDay[$day] ?? 0) + $cents;
        }
        ksort($codByDay);

        return [
            'range' => self::dates($scope),
            'currency' => 'PHP',
            'credit_sales' => [
                'total' => Money::formatCents($sales),
                'previous_total' => Money::formatCents(self::cents(self::sales($scope->previous())->sum('store_credit_purchases.amount'))),
                'purchases' => array_sum(array_column($plans, 'purchases')),
                'by_day' => self::map(array_map(fn (int $cents): string => Money::formatCents($cents), $byDay)),
                'by_day_by_plan' => self::map(array_map(fn (array $day): array => array_map(fn (int $cents): string => Money::formatCents($cents), $day), $byDayByPlan)),
                'by_plan' => array_map(fn (array $plan): array => ['code' => $plan['code'], 'name' => $plan['name'], 'purchases' => $plan['purchases'], 'total' => Money::formatCents($plan['cents'])], $plans),
            ],
            'store_fees' => [
                'total' => $fees['total'],
                'service_fee' => $fees['service_fee'],
                'cod_conversion_fee' => $fees['cod_conversion_fee'],
                'bookings' => (clone $paid)->count(),
                'by_day' => self::map($fees['days']),
            ],
            'cod_handled' => [
                'total' => Money::formatCents($cod),
                'parcels' => $settlements->count(),
                'by_day' => self::map(array_map(fn (int $cents): string => Money::formatCents($cents), $codByDay)),
            ],
            'deferred_cod' => $this->deferredCod($scope),
        ];
    }

    /** Parcel space across matching listed stores as it is now, every store's fullness, and stores by stage. */
    public function space(AnalyticsScope $scope): array
    {
        $listed = $scope->stores()->listed()->with('settings')->get(['stores.id', 'stores.name', 'stores.barangay', 'stores.city']);
        $bands = array_fill_keys([...array_keys(self::BANDS), 'unset'], 0);
        $stores = $listed->map(function (Store $store) use (&$bands): array {
            $maximum = (int) ($store->settings?->max_parcel_capacity ?? 0);
            $held = (int) ($store->settings?->current_parcel_count ?? 0);
            $reserved = (int) ($store->settings?->reserved_parcel_count ?? 0);
            $band = 'unset';
            if ($maximum > 0) {
                $percent = ($held + $reserved) * 100 / $maximum;
                $band = collect(self::BANDS)->search(fn (int $floor): bool => $percent >= $floor);
            }
            $bands[$band]++;

            return ['id' => (int) $store->id, 'name' => $store->name, 'barangay' => $store->barangay, 'city' => $store->city, 'maximum' => $maximum, 'held' => $held, 'reserved' => $reserved];
        })
            // ponytail: every matching listed store, unpaged; page or cap it past ~2,000 listed stores.
            ->sortByDesc(fn (array $store): float => $store['maximum'] > 0 ? ($store['held'] + $store['reserved']) / $store['maximum'] : -1)
            ->values()->all();
        $inPlace = fn () => Store::query()->when($scope->area !== null, fn (Builder $stores) => $stores->where('stores.'.AnalyticsScope::COLUMNS[$scope->level], $scope->area));
        $onNetwork = $scope->stores(false)->count();
        $listedCount = $scope->stores(false)->listed()->count();

        return [
            'capacity' => self::capacity($scope->stores()->listed()),
            'bands' => $bands,
            'stores' => $stores,
            'stages' => [
                'pending_review' => $inPlace()->where('application_status', StoreApplicationStatus::PendingReview->value)->count(),
                'changes_requested' => $inPlace()->where('application_status', StoreApplicationStatus::ChangesRequested->value)->count(),
                'listed' => $listedCount,
                'not_listed' => $onNetwork - $listedCount,
            ],
        ];
    }

    /** Ratings left in the range: the score spread, the visible-only average, and the stores with most low (1 or 2 star) ratings. */
    public function ratings(AnalyticsScope $scope): array
    {
        $ratings = Rating::query()->whereBetween('ratings.created_at', [$scope->from, $scope->to]);
        if ($scope->filtersBookings()) {
            $ratings->whereIn('ratings.booking_id', $scope->filterBookings(Booking::query())->select('bookings.id'));
        }
        $byScore = self::grouped($ratings, 'ratings.score');
        $total = array_sum($byScore);
        $visible = (clone $ratings)->where('ratings.is_visible', true)->count();
        $average = (clone $ratings)->where('ratings.is_visible', true)->avg('ratings.score');
        $low = self::grouped((clone $ratings)->where('ratings.score', '<=', 2), 'ratings.store_id');
        arsort($low);
        $top = array_slice($low, 0, 3, true);
        $stores = Store::query()->whereIn('id', array_keys($top))
            ->withAvg(['ratings as visible_average' => fn ($visibleRatings) => $visibleRatings->where('ratings.is_visible', true)
                ->whereBetween('ratings.created_at', [$scope->from, $scope->to])
                ->when($scope->filtersBookings(), fn ($filtered) => $filtered->whereIn('ratings.booking_id', $scope->filterBookings(Booking::query())->select('bookings.id')))], 'score')
            ->get()->keyBy('id');

        return [
            'range' => self::dates($scope),
            'total' => $total,
            'visible' => $visible,
            'hidden' => $total - $visible,
            'average' => $average === null ? null : round((float) $average, 2),
            'by_score' => array_map(fn (int $score): int => (int) ($byScore[$score] ?? 0), [1 => 1, 2 => 2, 3 => 3, 4 => 4, 5 => 5]),
            'low' => (int) (($byScore[1] ?? 0) + ($byScore[2] ?? 0)),
            'most_low' => collect($top)->map(fn (int $count, int|string $id): ?array => ($store = $stores->get($id)) ? [
                'id' => (int) $store->id, 'name' => $store->name, 'barangay' => $store->barangay, 'city' => $store->city,
                'listed' => $store->application_status === StoreApplicationStatus::Approved && $store->listing_status->value === 'active',
                'low' => $count, 'average' => $store->visible_average === null ? null : round((float) $store->visible_average, 2),
            ] : null)->filter()->values()->all(),
        ];
    }

    /**
     * Rule-based findings, in a fixed order of importance, at most five. The figures are returned; the
     * console words them. None of them needs history the network doesn't keep (no capacity snapshots).
     *
     * @return list<array{key: string, count: int, change_pct: float|null, type: string|null, stores: list<array<string, mixed>>, areas: list<array<string, mixed>>, days: array{current: mixed, previous: mixed}}>
     */
    public function findings(AnalyticsScope $scope): array
    {
        $previous = $scope->previous();
        $finding = fn (string $key, int $count, array $extra = []): array => ['key' => $key, 'count' => $count, 'change_pct' => null, 'type' => null, 'stores' => [], 'areas' => [], 'days' => ['current' => self::map([]), 'previous' => self::map([])], ...$extra];
        $findings = [];

        $full = $scope->stores()->nearFull();
        $fullCount = (clone $full)->count();
        if ($fullCount > 0) {
            $fullest = $full->orderByRaw('(store_settings.current_parcel_count + store_settings.reserved_parcel_count) * 1.0 / store_settings.max_parcel_capacity DESC')
                ->orderBy('stores.id')->limit(6)
                ->get(['stores.id', 'stores.name', 'stores.barangay', 'store_settings.current_parcel_count', 'store_settings.reserved_parcel_count', 'store_settings.max_parcel_capacity']);
            $findings[] = $finding('near_full', $fullCount, ['stores' => $fullest->map(fn (Store $store): array => [
                'id' => (int) $store->id, 'name' => $store->name, 'barangay' => $store->barangay,
                'percent' => (int) floor(((int) $store->current_parcel_count + (int) $store->reserved_parcel_count) * 100 / (int) $store->max_parcel_capacity), 'credits' => null,
            ])->values()->all()]);
        }

        $unanswered = fn (AnalyticsScope $at) => $at->bookings()->where('bookings.booking_type', BookingType::OnDemand->value)
            ->where('bookings.status', BookingStatus::Expired->value)->whereNull('bookings.accepted_at')->whereNull('bookings.declined_at');
        $count = $unanswered($scope)->count();
        if ($count >= self::UNANSWERED_MIN) {
            $before = $unanswered($previous)->count();
            $findings[] = $finding('unanswered_on_demand', $count, [
                'change_pct' => self::growth($count, $before),
                'days' => ['current' => self::countByDay($unanswered($scope), 'bookings.created_at'), 'previous' => self::countByDay($unanswered($previous), 'bookings.created_at')],
            ]);
        }

        $column = $scope->childColumn();
        if ($column !== null) {
            $now = self::grouped(self::withStores($scope->bookings()), "stores.{$column}", 'COUNT(DISTINCT bookings.shopper_profile_id)');
            $then = self::grouped(self::withStores($previous->bookings()), "stores.{$column}", 'COUNT(DISTINCT bookings.shopper_profile_id)');
            $newStores = self::grouped($scope->stores(false)->whereBetween('stores.reviewed_at', [$scope->from, $scope->to]), "stores.{$column}");
            $areas = [];
            foreach ($now as $code => $current) {
                $before = (int) ($then[$code] ?? 0);
                $growth = self::growth((int) $current, $before);
                if ($current >= self::OUTGROWING_MIN_SHOPPERS && ($growth === null || $growth >= self::OUTGROWING_MIN_GROWTH) && ! isset($newStores[$code])) {
                    $areas[] = ['code' => (string) $code, 'name' => $this->places->name((string) $code) ?? (string) $code, 'current' => (int) $current, 'previous' => $before];
                }
            }
            usort($areas, fn (array $a, array $b): int => ($b['current'] - $b['previous']) <=> ($a['current'] - $a['previous']));
            if ($areas !== []) {
                $findings[] = $finding('shoppers_outgrowing_stores', count($areas), ['areas' => array_slice($areas, 0, 3)]);
            }
        }

        $fastest = null;
        $current = self::grouped($scope->bookings(), 'bookings.booking_type');
        $before = self::grouped($previous->bookings(), 'bookings.booking_type');
        foreach (BookingType::cases() as $type) {
            $then = (int) ($before[$type->value] ?? 0);
            $growth = self::growth((int) ($current[$type->value] ?? 0), $then);
            if ($then >= self::TYPE_MIN_PREVIOUS && $growth !== null && $growth >= self::TYPE_MIN_GROWTH && ($fastest === null || $growth > $fastest[1])) {
                $fastest = [$type->value, $growth];
            }
        }
        if ($fastest !== null) {
            $ofType = fn (AnalyticsScope $at) => $at->bookings()->where('bookings.booking_type', $fastest[0]);
            $findings[] = $finding('fastest_growing_type', (int) $current[$fastest[0]], [
                'type' => $fastest[0], 'change_pct' => $fastest[1],
                'days' => ['current' => self::countByDay($ofType($scope), 'bookings.created_at'), 'previous' => self::countByDay($ofType($previous), 'bookings.created_at')],
            ]);
        }

        $lowCount = $scope->stores()->lowCredit()->count();
        if ($lowCount > 0) {
            $low = $scope->stores()->lowCredit()->withSum('creditLedgerEntries as credit_balance', 'delta')->with('settings')->orderBy('stores.name')->limit(6)->get();
            $findings[] = $finding('low_credit', $lowCount, ['stores' => $low->map(fn (Store $store): array => [
                'id' => (int) $store->id, 'name' => $store->name, 'barangay' => $store->barangay, 'percent' => null,
                'credits' => max(0, (int) $store->credit_balance - (int) ($store->settings?->reserved_parcel_count ?? 0)),
            ])->values()->all()]);
        }

        return array_slice($findings, 0, 5);
    }

    /** @return list<array{level: string, code: string, name: string, path: string, stores: int}> places found by name, or a place's children (the regions when none) */
    public function places(?string $search, ?string $level, ?string $code): array
    {
        if ($search !== null) {
            $hits = $this->places->search($search);
        } else {
            $childLevel = AnalyticsScope::CHILD[$level ?? 'network'];
            $hits = $childLevel === 'store' ? [] : collect($this->places->children($code))
                ->map(fn (string $name, int|string $child): array => ['level' => $childLevel, 'code' => (string) $child, 'name' => $name])->values()->all();
        }
        $counts = [];
        foreach (collect($hits)->groupBy('level') as $hitLevel => $group) {
            $column = AnalyticsScope::COLUMNS[$hitLevel];
            $counts += self::grouped(Store::query()->onNetwork()->whereIn("stores.{$column}", $group->pluck('code')->all()), "stores.{$column}");
        }

        return array_map(fn (array $hit): array => [
            ...$hit,
            'path' => implode(', ', array_reverse(array_column(array_slice($this->places->path($hit['code']), 0, -1), 'name'))),
            'stores' => (int) ($counts[$hit['code']] ?? 0),
        ], $hits);
    }

    /**
     * Where each booking made in the range stands now. Every stage holds the one after it, and each
     * drop-off is the difference between two stages split by the reason, so the figures always add up.
     *
     * @return array{requested: int, answered: int, accepted: int, paid: int, picked_up: int, not_answered: array{expired: int, waiting: int, other: int}, declined: int, unpaid: array{waiting_payment: int, cancelled: int}, after_paid: array{active: int, not_picked_up: int}}
     */
    private static function funnel(Builder $bookings): array
    {
        $count = fn (string $condition): string => "COALESCE(SUM(CASE WHEN {$condition} THEN 1 ELSE 0 END), 0)";
        $answered = '(bookings.accepted_at IS NOT NULL OR bookings.declined_at IS NOT NULL)';
        $row = (clone $bookings)->toBase()
            ->selectRaw('COUNT(*) as requested')
            ->selectRaw($count($answered).' as answered')
            ->selectRaw($count('bookings.accepted_at IS NOT NULL').' as accepted')
            ->selectRaw($count('bookings.accepted_at IS NOT NULL AND bookings.activated_at IS NOT NULL').' as paid')
            ->selectRaw($count("bookings.accepted_at IS NOT NULL AND bookings.activated_at IS NOT NULL AND bookings.status = 'completed'").' as picked_up')
            ->selectRaw($count("NOT {$answered} AND bookings.status = 'expired'").' as not_answered_expired')
            ->selectRaw($count("NOT {$answered} AND bookings.status = 'pending'").' as not_answered_waiting')
            ->selectRaw($count("bookings.accepted_at IS NOT NULL AND bookings.activated_at IS NULL AND bookings.status = 'payment_required'").' as unpaid_waiting')
            ->selectRaw($count("bookings.accepted_at IS NOT NULL AND bookings.activated_at IS NOT NULL AND bookings.status = 'active'").' as after_active')
            ->first();
        $int = fn (string $key): int => (int) ($row->{$key} ?? 0);

        return [
            'requested' => $int('requested'),
            'answered' => $int('answered'),
            'accepted' => $int('accepted'),
            'paid' => $int('paid'),
            'picked_up' => $int('picked_up'),
            'not_answered' => [
                'expired' => $int('not_answered_expired'),
                'waiting' => $int('not_answered_waiting'),
                // Withdrawn by the shopper before the store answered.
                'other' => $int('requested') - $int('answered') - $int('not_answered_expired') - $int('not_answered_waiting'),
            ],
            'declined' => $int('answered') - $int('accepted'),
            'unpaid' => ['waiting_payment' => $int('unpaid_waiting'), 'cancelled' => $int('accepted') - $int('paid') - $int('unpaid_waiting')],
            'after_paid' => ['active' => $int('after_active'), 'not_picked_up' => $int('paid') - $int('picked_up') - $int('after_active')],
        ];
    }

    /** @return array{maximum: int, reserved: int, held: int} */
    public static function capacity(Builder $stores): array
    {
        $capacity = (clone $stores)->leftJoin('store_settings as capacity_settings', 'capacity_settings.store_id', '=', 'stores.id')
            ->selectRaw('COALESCE(SUM(capacity_settings.max_parcel_capacity), 0) as maximum')
            ->selectRaw('COALESCE(SUM(capacity_settings.reserved_parcel_count), 0) as reserved')
            ->selectRaw('COALESCE(SUM(capacity_settings.current_parcel_count), 0) as held')
            ->toBase()->first();

        return ['maximum' => (int) $capacity->maximum, 'reserved' => (int) $capacity->reserved, 'held' => (int) $capacity->held];
    }

    /** @return array{level: string, code: string|null, name: string, path: list<array{level: string, code: string, name: string}>} */
    private function scopeInfo(AnalyticsScope $scope): array
    {
        return [
            'level' => $scope->levelName(),
            'code' => $scope->area,
            'name' => $scope->area === null ? 'Whole network' : ($this->places->name($scope->area) ?? $scope->area),
            'path' => $scope->area === null ? [] : $this->places->path($scope->area),
        ];
    }

    /** @return list<array{id: int, name: string, latitude: float, longitude: float, listed: bool, low_credit: bool, near_full: bool, matches: bool, credits_available: int, bookings: int}> */
    private function storePoints(AnalyticsScope $scope): array
    {
        $ids = fn (Builder $stores): array => array_flip($stores->pluck('stores.id')->map(fn ($id): int => (int) $id)->all());
        $listed = $ids($scope->stores(false)->listed());
        $low = $ids($scope->stores(false)->lowCredit());
        $full = $ids($scope->stores(false)->nearFull());
        $matching = $ids($scope->stores());
        $bookings = self::grouped($scope->anyStore()->bookings(), 'bookings.store_id');

        return $scope->stores(false)->with('settings')->withSum('creditLedgerEntries as credit_balance', 'delta')->orderBy('stores.name')->get()
            ->map(fn (Store $store): array => [
                'id' => (int) $store->id,
                'name' => $store->name,
                'latitude' => (float) $store->latitude,
                'longitude' => (float) $store->longitude,
                'listed' => isset($listed[$store->id]),
                'low_credit' => isset($low[$store->id]),
                'near_full' => isset($full[$store->id]),
                'matches' => isset($matching[$store->id]),
                'credits_available' => max(0, (int) $store->credit_balance - (int) ($store->settings?->reserved_parcel_count ?? 0)),
                'bookings' => (int) ($bookings[$store->id] ?? 0),
            ])->values()->all();
    }

    /** @return list<array{id: int, name: string, barangay: string|null, city: string|null, bookings: int, previous_bookings: int}> */
    private function topStores(AnalyticsScope $scope, AnalyticsScope $previous): array
    {
        $counts = self::grouped($scope->bookings(), 'bookings.store_id');
        arsort($counts);
        $top = array_slice($counts, 0, 5, true);
        if ($top === []) {
            return [];
        }
        $before = self::grouped($previous->bookings()->whereIn('bookings.store_id', array_keys($top)), 'bookings.store_id');
        $stores = Store::query()->whereIn('id', array_keys($top))->get(['id', 'name', 'barangay', 'city'])->keyBy('id');

        return collect($top)->map(fn (int $count, int|string $id): array => [
            'id' => (int) $id, 'name' => $stores->get($id)?->name ?? '', 'barangay' => $stores->get($id)?->barangay, 'city' => $stores->get($id)?->city,
            'bookings' => $count, 'previous_bookings' => (int) ($before[$id] ?? 0),
        ])->values()->all();
    }

    /** @return array{not_yet_due: string, overdue: string, defaulted: string, shoppers_late: int} */
    private function deferredCod(AnalyticsScope $scope): array
    {
        $records = function () use ($scope): Builder {
            $query = DeferredCodRecord::query();
            $this->forScopedParcels($query, 'deferred_cod_records.parcel_id', $scope);

            return $query;
        };
        // The COD principal the store advanced: a wallet repayment's conversion fee is the store's income, kept apart.
        $owed = fn (Builder $query): string => Money::formatCents(self::cents($query->toBase()->selectRaw('ROUND(SUM(deferred_cod_records.cod_amount), 2) as owed')->value('owed')));
        $late = fn (Builder $query) => $query->where(fn (Builder $any) => $any->where(fn (Builder $overdue) => $overdue->overdue())
            ->orWhere('deferred_cod_records.status', DeferredCodStatus::Defaulted->value));

        return [
            'not_yet_due' => $owed($records()->where('deferred_cod_records.status', DeferredCodStatus::PaidByStore->value)->where('deferred_cod_records.reimbursement_due_at', '>', now())),
            'overdue' => $owed($records()->overdue()),
            'defaulted' => $owed($records()->where('deferred_cod_records.status', DeferredCodStatus::Defaulted->value)),
            'shoppers_late' => (int) $late($records()->withShopper())->distinct()->count('shopper_profiles.user_id'),
        ];
    }

    /** Narrows parcel-keyed money (settlements, Deferred COD) to parcels of bookings under the scope's filters. */
    private function forScopedParcels(Builder $query, string $column, AnalyticsScope $scope): void
    {
        if ($scope->filtersBookings()) {
            $query->whereIn($column, Parcel::query()->whereIn('booking_id', $scope->filterBookings(Booking::query())->select('bookings.id'))->select('parcels.id'));
        }
    }

    /**
     * Confirmed credit purchases in the range, at stores under the place and status filters. The map
     * passes `onNetwork` so a place's children always add up to it; the Revenue tab counts every
     * confirmed purchase, including one from a store that has since left the network.
     *
     * @return Builder<StoreCreditPurchase>
     */
    private static function sales(AnalyticsScope $scope, bool $onNetwork = false): Builder
    {
        $purchases = StoreCreditPurchase::query()->where('store_credit_purchases.status', CreditPurchaseStatus::Confirmed->value)
            ->whereBetween('store_credit_purchases.confirmed_at', [$scope->from, $scope->to]);
        if ($onNetwork || $scope->filtersStores()) {
            $purchases->whereIn('store_credit_purchases.store_id', $scope->stores()->select('stores.id'));
        }

        return $purchases;
    }

    private static function bookedShoppers(AnalyticsScope $scope): int
    {
        return (int) $scope->bookings()->toBase()->selectRaw('COUNT(DISTINCT bookings.shopper_profile_id) as shoppers')->value('shoppers');
    }

    private static function withStores(Builder $query, string $table = 'bookings'): Builder
    {
        return (clone $query)->join('stores', 'stores.id', '=', "{$table}.store_id");
    }

    /** @return array<int|string, int|float|string> one aggregate per value of `column`, nulls dropped */
    private static function grouped(Builder $query, string $column, string $aggregate = 'COUNT(*)'): array
    {
        return (clone $query)->toBase()->selectRaw("{$column} as grouped_key, {$aggregate} as grouped_value")
            ->whereNotNull($column)->groupBy($column)->pluck('grouped_value', 'grouped_key')
            ->map(fn ($value) => str_starts_with($aggregate, 'COUNT(') ? (int) $value : $value)->all();
    }

    /** @return array<string, int>|\stdClass */
    private static function byDay(Collection $rows): array|\stdClass
    {
        return self::map($rows->countBy(fn ($row): string => now()->parse($row->created_at, 'UTC')->timezone('Asia/Manila')->toDateString())->sortKeys()->all());
    }

    private static function cents(mixed $amount): int
    {
        return (int) round(((float) ($amount ?? 0)) * 100);
    }

    private static function growth(int $current, int $previous): ?float
    {
        return $previous === 0 ? null : round(($current - $previous) * 100 / $previous, 1);
    }

    /** @return array{from: string, to: string} */
    private static function dates(AnalyticsScope $scope): array
    {
        return ['from' => $scope->from->timezone('Asia/Manila')->toDateString(), 'to' => $scope->to->timezone('Asia/Manila')->toDateString()];
    }
}
