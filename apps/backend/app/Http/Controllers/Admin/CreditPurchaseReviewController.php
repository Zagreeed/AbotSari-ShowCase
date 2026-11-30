<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminMutationRequest;
use App\Http\Requests\Admin\AdminReasonRequest;
use App\Http\Requests\Admin\CreditPurchaseRecordsRequest;
use App\Http\Resources\CreditPurchaseResource;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Services\Admin\AdminExports;
use App\Services\Admin\CreditPurchaseReviewService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** PayMongo checkout confirms its own purchases; an Administrator decides only legacy manual top-ups. */
class CreditPurchaseReviewController extends Controller
{
    /**
     * Credit checkouts, newest first; `from` and `to` are the Philippine days they were started. Like credit
     * sales, they follow only the place and store-status filters, never the booking-type or shopper filters.
     */
    public function index(CreditPurchaseRecordsRequest $request): AnonymousResourceCollection
    {
        return CreditPurchaseResource::collection($this->filtered($request)->paginate($request->integer('per_page', 15)));
    }

    #[ApiResponse(200, 'Excel sheet of the filtered credit checkouts.', mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', format: 'binary')]
    public function export(CreditPurchaseRecordsRequest $request, AdminExports $exports): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'purchases');
        $exports->creditPurchases($this->filtered($request), $path);

        return response()->download($path, 'credit-checkouts-'.now('Asia/Manila')->toDateString().'.xlsx', ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend();
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this decision.', required: true, type: 'string', infer: false)]
    public function confirm(AdminMutationRequest $request, StoreCreditPurchase $purchase, CreditPurchaseReviewService $service): CreditPurchaseResource
    {
        return new CreditPurchaseResource($service->confirm($request->user()->administratorProfile, $purchase, $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this decision.', required: true, type: 'string', infer: false)]
    public function reject(AdminReasonRequest $request, StoreCreditPurchase $purchase, CreditPurchaseReviewService $service): CreditPurchaseResource
    {
        return new CreditPurchaseResource($service->reject($request->user()->administratorProfile, $purchase, $request->validated('reason'), $request->idempotencyKey()));
    }

    /** @return Builder<StoreCreditPurchase> */
    private function filtered(CreditPurchaseRecordsRequest $request): Builder
    {
        $scope = $request->analyticsScope(null);
        $query = StoreCreditPurchase::query()->with(['store', 'paymentReferences.proofFile']);
        if ($statuses = $request->listOfField('status')) {
            $query->whereIn('store_credit_purchases.status', $statuses);
        }
        if ($request->filled('store_id')) {
            $query->where('store_credit_purchases.store_id', $request->integer('store_id'));
        }
        if ($scope->filtersStores()) {
            $query->whereIn('store_credit_purchases.store_id', $scope->stores()->select('stores.id'));
        }
        if ($pattern = $request->searchPattern()) {
            $digits = ctype_digit((string) $request->validated('search')) ? (int) $request->validated('search') : 0;
            $query->where(fn (Builder $any) => $any->where('store_credit_purchases.id', $digits)
                ->orWhereIn('store_credit_purchases.store_id', Store::query()->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])->select('id')));
        }
        [$from, $to] = $request->range();
        $query->when($from, fn ($dated) => $dated->where('store_credit_purchases.created_at', '>=', $from))
            ->when($to, fn ($dated) => $dated->where('store_credit_purchases.created_at', '<=', $to));

        return match ($request->sort()) {
            'oldest' => $query->oldest('store_credit_purchases.id'),
            'amount' => $query->orderBy('store_credit_purchases.amount')->orderBy('store_credit_purchases.id'),
            '-amount' => $query->orderByDesc('store_credit_purchases.amount')->orderByDesc('store_credit_purchases.id'),
            default => $query->latest('store_credit_purchases.id'),
        };
    }
}
