<?php

namespace App\Services\Admin;

use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Booking;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * The Analytics filter bar, applied the same way everywhere: a span of Manila days, a place at any PSGC
 * level, store statuses (a store matching any of them counts), active shoppers only, and booking types.
 * Column names come only from the whitelists here, never from a request string.
 */
final readonly class AnalyticsScope
{
    public const STORE_STATUSES = ['listed', 'not_listed', 'low_credit', 'near_full'];

    /** Each level's column on `stores`. */
    public const COLUMNS = ['region' => 'region_code', 'province' => 'province_code', 'city' => 'city_code', 'barangay' => 'barangay_code'];

    /** What a scope's map is shaded by, one level down. */
    public const CHILD = ['network' => 'region', 'region' => 'province', 'province' => 'city', 'city' => 'barangay', 'barangay' => 'store'];

    /**
     * @param  list<string>  $storeStatuses
     * @param  list<string>  $types
     */
    public function __construct(
        public ?CarbonImmutable $from,
        public ?CarbonImmutable $to,
        public ?string $level,
        public ?string $area,
        public array $storeStatuses = [],
        public array $types = [],
        public bool $activeShoppers = false,
    ) {}

    /** The same filters over the same-length span just before this one. */
    public function previous(): self
    {
        $span = $this->to->getTimestamp() - $this->from->getTimestamp() + 1;

        return new self($this->from->subSeconds($span), $this->from->subSecond(), $this->level, $this->area, $this->storeStatuses, $this->types, $this->activeShoppers);
    }

    /** The same filters without the place, for "share of the network". */
    public function network(): self
    {
        return new self($this->from, $this->to, null, null, $this->storeStatuses, $this->types, $this->activeShoppers);
    }

    /** The same filters without the store statuses, for figures about every store in the place. */
    public function anyStore(): self
    {
        return new self($this->from, $this->to, $this->level, $this->area, [], $this->types, $this->activeShoppers);
    }

    public function levelName(): string
    {
        return $this->level ?? 'network';
    }

    public function childLevel(): string
    {
        return self::CHILD[$this->levelName()];
    }

    /** The `stores` column the scope's children are grouped by; null at barangay level, where the children are stores. */
    public function childColumn(): ?string
    {
        return self::COLUMNS[$this->childLevel()] ?? null;
    }

    public function filtersStores(): bool
    {
        return $this->area !== null || $this->storeStatuses !== [];
    }

    public function filtersBookings(): bool
    {
        return $this->filtersStores() || $this->types !== [] || $this->activeShoppers;
    }

    /**
     * Stores on the network in the place, narrowed to the picked statuses unless `withStatus` is false.
     *
     * @return Builder<Store>
     */
    public function stores(bool $withStatus = true): Builder
    {
        $stores = Store::query()->onNetwork();
        if ($this->area !== null) {
            $stores->where('stores.'.self::COLUMNS[$this->level], $this->area);
        }
        if ($withStatus && $this->storeStatuses !== []) {
            // Each status is its own id subquery, so near-full's join never leaks into the outer query.
            $stores->where(function (Builder $any): void {
                foreach ($this->storeStatuses as $status) {
                    $any->orWhereIn('stores.id', self::statusIds($status));
                }
            });
        }

        return $stores;
    }

    /**
     * Bookings made in the span, under every filter.
     *
     * @return Builder<Booking>
     */
    public function bookings(): Builder
    {
        return $this->filterBookings(Booking::query()->whereBetween('bookings.created_at', [$this->from, $this->to]));
    }

    /**
     * Applies the place, statuses, types and shopper filters (not the span) to a bookings query.
     *
     * @param  Builder<Booking>  $bookings
     * @return Builder<Booking>
     */
    public function filterBookings(Builder $bookings): Builder
    {
        if ($this->filtersStores()) {
            $bookings->whereIn('bookings.store_id', $this->stores()->select('stores.id'));
        }
        if ($this->types !== []) {
            $bookings->whereIn('bookings.booking_type', $this->types);
        }
        if ($this->activeShoppers) {
            $bookings->whereIn('bookings.shopper_profile_id', ShopperProfile::query()
                ->whereIn('user_id', User::query()->where('is_active', true)->select('id'))->select('id'));
        }

        return $bookings;
    }

    /** @return Builder<Store> */
    private static function statusIds(string $status): Builder
    {
        return match ($status) {
            'listed' => Store::query()->listed()->select('stores.id'),
            'low_credit' => Store::query()->lowCredit()->select('stores.id'),
            'near_full' => Store::query()->nearFull()->select('stores.id'),
            default => Store::query()->onNetwork()->where(fn (Builder $off) => $off
                ->where('stores.application_status', '!=', StoreApplicationStatus::Approved->value)
                ->orWhere('stores.listing_status', '!=', StoreListingStatus::Active->value))->select('stores.id'),
        };
    }
}
