<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminIndexRequest;
use App\Http\Requests\Admin\AdminRecordsRequest;
use App\Http\Requests\Admin\BookingRecordsRequest;
use App\Http\Requests\Admin\RatingRecordsRequest;
use App\Http\Requests\Admin\TransactionRecordsRequest;
use App\Http\Resources\AdminAuditLogResource;
use App\Http\Resources\AdminBookingResource;
use App\Http\Resources\AdminRatingResource;
use App\Http\Resources\AdminTransactionResource;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\CreditPlan;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentReference;
use App\Models\Rating;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\StoreOwnerProfile;
use App\Models\User;
use App\Services\Admin\AdminExports;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Dates on every list here are Philippine calendar days. */
class OversightController extends Controller
{
    private const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    public function auditLogs(AdminIndexRequest $request): AnonymousResourceCollection
    {
        $query = $this->auditQuery()->latest('occurred_at')->orderByDesc('id');
        $this->auditFilters($query, $request);

        return AdminAuditLogResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    public function systemActivity(AdminIndexRequest $request): AnonymousResourceCollection
    {
        $query = $this->auditQuery()->where('outcome', 'success')->latest('occurred_at')->orderByDesc('id');
        $this->auditFilters($query, $request);

        return AdminAuditLogResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    /** Bookings under the Analytics filter bar, by when they were made. */
    public function bookings(BookingRecordsRequest $request): AnonymousResourceCollection
    {
        return AdminBookingResource::collection($this->filteredBookings($request)->paginate($request->integer('per_page', 15)));
    }

    #[ApiResponse(200, 'Excel sheet of the filtered bookings.', mediaType: self::XLSX, format: 'binary')]
    public function bookingsExport(BookingRecordsRequest $request, AdminExports $exports): BinaryFileResponse
    {
        return $this->download(fn (string $path) => $exports->bookings($this->filteredBookings($request), $path), 'bookings');
    }

    /**
     * One row per payment, one purpose each; amounts of different purposes are never summed. Credit
     * purchase payments follow only the place and store-status filters, as credit sales do.
     */
    public function transactions(TransactionRecordsRequest $request): AnonymousResourceCollection
    {
        return AdminTransactionResource::collection($this->filteredTransactions($request)->paginate($request->integer('per_page', 15)));
    }

    #[ApiResponse(200, 'Excel sheet of the filtered transactions.', mediaType: self::XLSX, format: 'binary')]
    public function transactionsExport(TransactionRecordsRequest $request, AdminExports $exports): BinaryFileResponse
    {
        return $this->download(fn (string $path) => $exports->transactions($this->filteredTransactions($request), $path), 'transactions');
    }

    public function ratings(RatingRecordsRequest $request): AnonymousResourceCollection
    {
        return AdminRatingResource::collection($this->filteredRatings($request)->paginate($request->integer('per_page', 15)));
    }

    #[ApiResponse(200, 'Excel sheet of the filtered ratings.', mediaType: self::XLSX, format: 'binary')]
    public function ratingsExport(RatingRecordsRequest $request, AdminExports $exports): BinaryFileResponse
    {
        return $this->download(fn (string $path) => $exports->ratings($this->filteredRatings($request), $path), 'ratings');
    }

    /** @return Builder<Booking> */
    private function filteredBookings(BookingRecordsRequest $request): Builder
    {
        $query = $request->analyticsScope(null)->filterBookings(Booking::query())
            ->with(['store:id,name', 'shopper:id,user_id', 'parcels:id,booking_id,is_cod'])
            ->withCount(['parcels', 'parcels as cod_parcels_count' => fn ($parcels) => $parcels->where('is_cod', true)]);
        if ($statuses = $request->listOfField('status')) {
            $query->whereIn('bookings.status', $statuses);
        }
        if ($request->filled('store_id')) {
            $query->where('bookings.store_id', $request->integer('store_id'));
        }
        if ($request->filled('user_id')) {
            // On bookings, user_id is the shopper's account.
            $query->whereHas('shopper', fn ($shoppers) => $shoppers->where('user_id', $request->integer('user_id')));
        }
        if ($pattern = $request->searchPattern()) {
            $digits = ctype_digit((string) $request->validated('search')) ? (int) $request->validated('search') : null;
            $query->where(fn (Builder $any) => $any->where('bookings.id', $digits ?? 0)
                ->orWhereIn('bookings.store_id', Store::query()->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])->select('id')));
        }
        $this->dates($query, $request, 'bookings.created_at');

        return $request->sort() === 'oldest' ? $query->oldest('bookings.id') : $query->latest('bookings.id');
    }

    /** @return Builder<PaymentReference> */
    private function filteredTransactions(TransactionRecordsRequest $request): Builder
    {
        $scope = $request->analyticsScope(null);
        $query = PaymentReference::query()->with(['booking.store:id,name', 'creditPurchase.store:id,name', 'deferredCodRecord.parcel.booking.store:id,name']);
        if ($statuses = $request->listOfField('status')) {
            $query->whereIn('payment_references.status', $statuses);
        }
        if ($purposes = $request->listOfField('purpose')) {
            $query->whereIn('payment_references.purpose', $purposes);
        }
        if ($scope->filtersBookings() || $request->filled('store_id')) {
            // Booking-linked payments follow every filter; credit purchases only the place and store status.
            $bookings = $scope->filterBookings(Booking::query())
                ->when($request->filled('store_id'), fn ($booked) => $booked->where('bookings.store_id', $request->integer('store_id')))
                ->select('bookings.id');
            $stores = $scope->stores()->when($request->filled('store_id'), fn ($stores) => $stores->where('stores.id', $request->integer('store_id')))->select('stores.id');
            $query->where(function (Builder $any) use ($bookings, $stores): void {
                $any->whereIn('payment_references.booking_id', $bookings)
                    ->orWhereIn('payment_references.deferred_cod_record_id', DeferredCodRecord::query()
                        ->whereIn('parcel_id', Parcel::query()->whereIn('booking_id', $bookings)->select('id'))->select('id'));
                // A credit purchase belongs to a store, not a booking: like credit sales, it follows only the
                // place and store-status filters, never the booking-type or shopper filters.
                $any->orWhereIn('payment_references.store_credit_purchase_id', StoreCreditPurchase::query()->whereIn('store_id', $stores)->select('id'));
            });
        }
        if ($pattern = $request->searchPattern()) {
            $digits = ctype_digit((string) $request->validated('search')) ? (int) $request->validated('search') : 0;
            $named = Store::query()->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])->select('id');
            $query->where(fn (Builder $any) => $any->whereIn('payment_references.id', [$digits])
                ->orWhere('payment_references.booking_id', $digits)
                ->orWhere('payment_references.store_credit_purchase_id', $digits)
                ->orWhereIn('payment_references.booking_id', Booking::query()->whereIn('store_id', $named)->select('id'))
                ->orWhereIn('payment_references.store_credit_purchase_id', StoreCreditPurchase::query()->whereIn('store_id', $named)->select('id')));
        }
        $this->dates($query, $request, 'payment_references.submitted_at');

        return match ($request->sort()) {
            'oldest' => $query->oldest('payment_references.id'),
            'amount' => $query->orderBy('payment_references.amount')->orderBy('payment_references.id'),
            '-amount' => $query->orderByDesc('payment_references.amount')->orderByDesc('payment_references.id'),
            default => $query->latest('payment_references.id'),
        };
    }

    /** @return Builder<Rating> */
    private function filteredRatings(RatingRecordsRequest $request): Builder
    {
        $scope = $request->analyticsScope(null);
        $query = Rating::query()->with(['store:id,name', 'shopper:id,user_id']);
        if ($scope->filtersBookings()) {
            $query->whereIn('ratings.booking_id', $scope->filterBookings(Booking::query())->select('bookings.id'));
        }
        if ($request->filled('store_id')) {
            $query->where('ratings.store_id', $request->integer('store_id'));
        }
        if ($request->filled('user_id')) {
            $query->whereIn('ratings.shopper_profile_id', ShopperProfile::query()->where('user_id', $request->integer('user_id'))->select('id'));
        }
        if ($scores = $request->listOfField('score')) {
            $query->whereIn('ratings.score', array_map('intval', $scores));
        }
        if ($request->filled('visibility')) {
            $query->where('ratings.is_visible', $request->validated('visibility') === 'shown');
        }
        if ($pattern = $request->searchPattern()) {
            $query->where(fn (Builder $any) => $any->whereRaw("ratings.comment LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereIn('ratings.store_id', Store::query()->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])->select('id')));
        }
        $this->dates($query, $request, 'ratings.created_at');

        return match ($request->sort()) {
            'oldest' => $query->oldest('ratings.id'),
            'score' => $query->orderBy('ratings.score')->latest('ratings.id'),
            '-score' => $query->orderByDesc('ratings.score')->latest('ratings.id'),
            default => $query->latest('ratings.id'),
        };
    }

    private function dates(Builder $query, AdminRecordsRequest $request, string $column): void
    {
        [$from, $to] = $request->range();
        $query->when($from, fn ($dated) => $dated->where($column, '>=', $from))->when($to, fn ($dated) => $dated->where($column, '<=', $to));
    }

    private function download(callable $write, string $name): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), $name);
        $write($path);

        return response()->download($path, $name.'-'.now('Asia/Manila')->toDateString().'.xlsx', ['Content-Type' => self::XLSX])->deleteFileAfterSend();
    }

    /** Audit rows with what the resource needs to name the actor and the subject. */
    private function auditQuery(): Builder
    {
        // Deleted stores, plans and accounts still name their old rows.
        $withTrashed = fn (Builder|Relation $query) => $query->withTrashed();

        return AuditLog::query()->with([
            'actor' => $withTrashed,
            'subject' => fn (MorphTo $subject) => $subject
                ->constrain([Store::class => $withTrashed, CreditPlan::class => $withTrashed, User::class => $withTrashed])
                ->morphWith([
                    StoreOwnerProfile::class => ['user' => $withTrashed],
                    ShopperProfile::class => ['user' => $withTrashed],
                ]),
        ]);
    }

    private function auditFilters(Builder $query, AdminIndexRequest $request): void
    {
        if ($request->filled('type')) {
            $prefixes = array_values(array_filter(array_map('trim', explode(',', (string) $request->validated('type')))));
            $query->where(function (Builder $any) use ($prefixes): void {
                foreach ($prefixes as $prefix) {
                    $any->orWhereRaw("action LIKE ? ESCAPE '!'", [str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $prefix).'%']);
                }
            });
        }
        if ($request->filled('outcome')) {
            $request->validated('outcome') === 'refused'
                ? $query->where('outcome', '!=', 'success')
                : $query->where('outcome', 'success');
        }
        if ($request->filled('role')) {
            $request->validated('role') === 'system'
                ? $query->whereNull('actor_user_id')
                : $query->whereHas('actor', fn (Builder $actors) => $actors->where('role', $request->validated('role')));
        }
        if ($request->filled('user_id')) {
            $query->where('actor_user_id', $request->integer('user_id'));
        }
        if ($request->filled('from')) {
            $query->where('occurred_at', '>=', CarbonImmutable::parse($request->validated('from'), 'Asia/Manila')->startOfDay()->utc());
        }
        if ($request->filled('to')) {
            $query->where('occurred_at', '<=', CarbonImmutable::parse($request->validated('to'), 'Asia/Manila')->endOfDay()->utc());
        }
    }
}
