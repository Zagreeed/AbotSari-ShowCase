<?php

namespace App\Http\Controllers\Admin;

use App\Actions\Credit\AdjustStoreCredits;
use App\Actions\Store\EditStoreProfileAsAdmin;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Http\Controllers\Admin\Concerns\CountsRows;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdjustStoreCreditsRequest;
use App\Http\Requests\Admin\AdminAnalyticsRequest;
use App\Http\Requests\Admin\AdminReasonRequest;
use App\Http\Requests\Admin\EditStoreProfileRequest;
use App\Http\Requests\Admin\StoreAnalyticsExportRequest;
use App\Http\Requests\Admin\StoreIndexRequest;
use App\Http\Resources\AdminCreditLedgerEntryResource;
use App\Http\Resources\AdminStoreResource;
use App\Models\Booking;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Services\Admin\AdminExports;
use App\Services\Admin\StoreListingService;
use App\Services\Booking\BookingEarnings;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Stores the network has taken on (approved, or approved once and inactive since). Applications live under /admin/store-applications. */
class StoreManagementController extends Controller
{
    use CountsRows;

    private const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    public function index(StoreIndexRequest $request): AnonymousResourceCollection
    {
        return AdminStoreResource::collection($this->filtered($request)->paginate($request->integer('per_page', 15)));
    }

    /**
     * How many stores each filter holds, for the filter tags.
     *
     * @response array{data: array{all: int, listed: int, not_listed: int, low_credit: int, near_full: int}}
     */
    public function counts(): JsonResponse
    {
        $all = Store::query()->onNetwork()->count();
        $listed = Store::query()->listed()->count();

        return response()->json(['data' => [
            'all' => $all,
            'listed' => $listed,
            'not_listed' => $all - $listed,
            'low_credit' => Store::query()->lowCredit()->count(),
            'near_full' => Store::query()->nearFull()->count(),
        ]]);
    }

    /**
     * The cities the network's stores are in, for the area filter.
     *
     * @response array{data: list<string>}
     */
    public function cities(): JsonResponse
    {
        return response()->json(['data' => Store::query()->onNetwork()->distinct()->orderBy('city')->pluck('city')->values()]);
    }

    /** The same rows as the list (same filter, city, search and sort; `ids` narrows it to picked rows), as a styled Excel download. */
    #[ApiResponse(200, 'Excel sheet of the filtered stores.', mediaType: self::XLSX, format: 'binary')]
    public function export(StoreIndexRequest $request, AdminExports $exports): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'stores');
        $exports->stores($this->filtered($request), $path);

        return response()->download($path, 'stores-'.now('Asia/Manila')->toDateString().'.xlsx', ['Content-Type' => self::XLSX])->deleteFileAfterSend();
    }

    public function show(Store $store): AdminStoreResource
    {
        return new AdminStoreResource(Store::query()->forAdmin()
            ->with(['statusHistories' => fn ($query) => $query->with('actor')->orderBy('occurred_at')->orderBy('id')])
            ->findOrFail($store->id));
    }

    /**
     * One store's bookings, its service-fee income and its credit movements over the range. Store fees
     * are the store's own income and are never added to anything else. `previous_total` counts the
     * bookings of the same-length range just before. `credits` sums the ledger by entry type.
     */
    #[ApiResponse(200, type: 'array{data: array{range: array{from: string, to: string}, bookings: array{total: int, previous_total: int, by_type: array<string, int>, by_status: array<string, int>, by_day: array<string, int>}, store_fees: array{total: string, by_day: array<string, string>}, credits: array<string, int>}}')]
    public function analytics(AdminAnalyticsRequest $request, Store $store): JsonResponse
    {
        [$from, $to] = $request->range();
        $span = $to->getTimestamp() - $from->getTimestamp() + 1;
        $bookings = Booking::query()->where('store_id', $store->id)->whereBetween('created_at', [$from, $to]);
        $fees = BookingEarnings::summaryOf(BookingEarnings::paidBookings()->where('store_id', $store->id)->whereBetween('completed_at', [$from, $to]));
        ksort($fees['days']);
        $credits = StoreCreditLedgerEntry::query()->where('store_id', $store->id)->whereBetween('occurred_at', [$from, $to])
            ->groupBy('entry_type')->selectRaw('entry_type, SUM(delta) as aggregate')->pluck('aggregate', 'entry_type')
            ->map(fn ($sum): int => (int) $sum)->all();

        return response()->json(['data' => [
            'range' => $request->rangeDates(),
            'bookings' => [
                'total' => (clone $bookings)->count(),
                'previous_total' => Booking::query()->where('store_id', $store->id)->whereBetween('created_at', [$from->subSeconds($span), $from->subSecond()])->count(),
                'by_type' => self::map(self::countBy($bookings, 'booking_type')),
                'by_status' => self::map(self::countBy($bookings, 'status')),
                'by_day' => self::countByDay($bookings, 'created_at'),
            ],
            'store_fees' => ['total' => $fees['total'], 'by_day' => self::map($fees['days'])],
            'credits' => self::map($credits),
        ]]);
    }

    /** The store's credit ledger, newest first. */
    public function ledger(Request $request, Store $store): AnonymousResourceCollection
    {
        $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        return AdminCreditLedgerEntryResource::collection(StoreCreditLedgerEntry::query()->where('store_id', $store->id)
            ->with(['purchase:id,plan_name', 'actor:id,first_name,last_name'])
            ->latest('occurred_at')->latest('id')->paginate($request->integer('per_page', 10)));
    }

    /** The store page's figures for the range, one sheet per picked section, as a styled Excel download. */
    #[ApiResponse(200, 'Excel workbook of the store analytics.', mediaType: self::XLSX, format: 'binary')]
    public function analyticsExport(StoreAnalyticsExportRequest $request, Store $store, AdminExports $exports): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'store');
        $exports->analytics($store, $request, $path);

        return response()->download($path, 'store-'.$store->id.'-'.$request->validated('from').'-to-'.$request->validated('to').'.xlsx', ['Content-Type' => self::XLSX])->deleteFileAfterSend();
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this change.', required: true, type: 'string', infer: false)]
    public function update(EditStoreProfileRequest $request, Store $store, EditStoreProfileAsAdmin $edit): AdminStoreResource
    {
        return new AdminStoreResource($edit->handle($request->user(), $store, $request->fields(), $request->validated('reason'), $request->idempotencyKey()));
    }

    /** Adds parcel credits as a manual ledger adjustment. No money moves, so it never counts as a sale. */
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this change.', required: true, type: 'string', infer: false)]
    public function adjustCredits(AdjustStoreCreditsRequest $request, Store $store, AdjustStoreCredits $adjust): AdminStoreResource
    {
        return new AdminStoreResource($adjust->handle($request->user(), $store, $request->integer('credits'), $request->validated('why'), $request->validated('reason'), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function deactivate(AdminReasonRequest $request, Store $store, StoreListingService $service): AdminStoreResource
    {
        return new AdminStoreResource($service->set($request->user()->administratorProfile, $store, StoreListingStatus::Inactive, $request->validated('reason'), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function reactivate(AdminReasonRequest $request, Store $store, StoreListingService $service): AdminStoreResource
    {
        return new AdminStoreResource($service->set($request->user()->administratorProfile, $store, StoreListingStatus::Active, $request->validated('reason'), $request->idempotencyKey()));
    }

    /** @return Builder<Store> */
    private function filtered(StoreIndexRequest $request): Builder
    {
        // stores.* keeps the near-full join's columns from shadowing the store's own.
        $query = Store::query()->select('stores.*')->onNetwork()->forAdmin();
        match ($request->validated('filter')) {
            'listed' => $query->listed(),
            'not_listed' => $query->where(fn ($builder) => $builder->where('stores.application_status', '!=', StoreApplicationStatus::Approved->value)
                ->orWhere('stores.listing_status', '!=', StoreListingStatus::Active->value)),
            'low_credit' => $query->lowCredit(),
            'near_full' => $query->nearFull(),
            default => null,
        };
        if ($ids = $request->ids()) {
            $query->whereIn('stores.id', $ids);
        }
        if ($request->filled('city')) {
            $query->where('stores.city', $request->validated('city'));
        }
        if ($request->filled('search')) {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $request->validated('search')).'%';
            $query->where(fn ($builder) => $builder->whereRaw("stores.name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereHas('owner.user', fn ($users) => $users->whereRaw("first_name LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$pattern])));
        }
        match ($request->validated('sort')) {
            '-name' => $query->orderByDesc('stores.name'),
            'newest' => $query->latest('stores.reviewed_at'),
            'oldest' => $query->oldest('stores.reviewed_at'),
            'credits' => $query->orderBy('credit_balance'),
            'bookings' => $query->orderByDesc('bookings_count'),
            default => $query->orderBy('stores.name'),
        };

        return $query->orderBy('stores.id');
    }
}
