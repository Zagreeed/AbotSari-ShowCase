<?php

namespace App\Http\Controllers;

use App\Actions\Credit\CancelCreditPurchase;
use App\Actions\Credit\SubmitCreditPurchase;
use App\Actions\Credit\SyncCreditPurchase;
use App\Http\Requests\Credit\CreditHistoryIndexRequest;
use App\Http\Requests\Credit\StoreCreditPurchaseRequest;
use App\Http\Requests\StoreOwner\ViewStoreOwnerRequest;
use App\Http\Resources\CreditLedgerEntryResource;
use App\Http\Resources\CreditPlanResource;
use App\Http\Resources\CreditPurchaseResource;
use App\Models\CreditPlan;
use App\Services\OwnedStoreService;
use App\Services\Payment\PayMongoCheckout;
use App\Services\StoreCreditBalanceService;
use App\Services\StoreEligibilityService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CreditController extends Controller
{
    public function __construct(private readonly OwnedStoreService $stores) {}

    public function plans(ViewStoreOwnerRequest $request): AnonymousResourceCollection
    {
        abort_unless($request->user()->storeOwnerProfile, 403);

        return CreditPlanResource::collection(CreditPlan::query()->where('is_active', true)->orderBy('price')->paginate(50));
    }

    /** `credits_low` is true at or below the low-credit warning line; `credit_checkout_available` false means credits cannot be bought right now; `credit_checkout_test_mode` means checkout moves no real money. */
    #[Response(type: 'array{data: array{credit_balance: int, reserved_credits: int, available_credits: int, credits_low: bool, is_eligible: bool, unavailable_reasons: list<string>, credit_checkout_available: bool, credit_checkout_test_mode: bool}}')]
    public function accessStatus(ViewStoreOwnerRequest $request, StoreCreditBalanceService $credits, StoreEligibilityService $eligibility, PayMongoCheckout $checkout): JsonResponse
    {
        $store = $this->stores->approved($request->user(), ['owner.user', 'settings', 'paymentMethods']);
        $result = $eligibility->evaluate($store);
        $balance = $credits->for($store);

        return response()->json(['data' => array_merge($balance, [
            'credits_low' => $balance['available_credits'] <= StoreCreditBalanceService::LOW_AVAILABLE,
            'is_eligible' => $result->isBookable,
            'unavailable_reasons' => $result->reasons,
            'credit_checkout_available' => $checkout->available(),
            'credit_checkout_test_mode' => $checkout->available() && $checkout->testMode(),
        ])]);
    }

    /** Starts a top-up. Open `checkout_url` to pay; credits are added only once a check finds the payment. */
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this request.', required: true, type: 'string', infer: false)]
    #[Response(409, 'Another top-up is still waiting for payment; the message names it.')]
    #[Response(429, 'Credit purchase rate limit exceeded.')]
    #[Response(503, 'Credit checkout temporarily unavailable.')]
    public function purchase(StoreCreditPurchaseRequest $request, SubmitCreditPurchase $action): JsonResponse
    {
        $store = $this->stores->approved($request->user());
        $plan = CreditPlan::query()->where('is_active', true)->findOrFail($request->integer('credit_plan_id'));
        $purchase = $action->handle($request->user(), $store, $plan, $request->idempotencyKey());

        return (new CreditPurchaseResource($purchase))->response()->setStatusCode(201);
    }

    public function purchases(CreditHistoryIndexRequest $request): AnonymousResourceCollection
    {
        $store = $this->stores->approved($request->user());

        return CreditPurchaseResource::collection($store->creditPurchases()->with('paymentReferences')->latest()->paginate($request->integer('per_page', 15))->withQueryString());
    }

    /** One top-up. A waiting one is checked with PayMongo first, so a paid top-up comes back confirmed. */
    public function show(ViewStoreOwnerRequest $request, int $purchase, SyncCreditPurchase $sync): CreditPurchaseResource
    {
        $model = $this->stores->approved($request->user())->creditPurchases()->findOrFail($purchase);

        return new CreditPurchaseResource($sync->handle($model)->load('paymentReferences'));
    }

    /** Closes a waiting top-up's checkout. Returns it confirmed instead if the payment already went through. */
    #[Response(409, 'A payment for this top-up is in progress, or its checkout is still starting.')]
    #[Response(503, 'Credit checkout temporarily unavailable.')]
    public function cancel(ViewStoreOwnerRequest $request, int $purchase, CancelCreditPurchase $action): CreditPurchaseResource
    {
        $model = $this->stores->approved($request->user())->creditPurchases()->findOrFail($purchase);

        return new CreditPurchaseResource($action->handle($model)->load('paymentReferences'));
    }

    public function ledger(CreditHistoryIndexRequest $request): AnonymousResourceCollection
    {
        $store = $this->stores->approved($request->user());

        return CreditLedgerEntryResource::collection($store->creditLedgerEntries()->latest('occurred_at')->paginate($request->integer('per_page', 15))->withQueryString());
    }
}
