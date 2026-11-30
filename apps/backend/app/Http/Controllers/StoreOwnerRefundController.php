<?php

namespace App\Http\Controllers;

use App\Actions\Payment\RecordRefundSettlement;
use App\Enums\PaymentMethod;
use App\Http\Requests\Payment\RecordRefundRequest;
use App\Http\Resources\PaymentReferenceResource;
use App\Models\Booking;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

final class StoreOwnerRefundController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this refund settlement.', required: true, type: 'string', infer: false)]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(RecordRefundRequest $request, int $booking, RecordRefundSettlement $action): JsonResponse
    {
        $owner = $request->user()->storeOwnerProfile;
        $model = Booking::query()->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $owner->id))->with('store')->findOrFail($booking);
        Gate::authorize('fulfil', $model);
        $payment = $action->handle(
            $owner,
            $model,
            PaymentMethod::from($request->string('payment_method')->toString()),
            $request->input('external_reference'),
            $request->file('proof'),
            $request->validated('allocations'),
            $request->idempotencyKey(),
        );

        return (new PaymentReferenceResource($payment))->response()->setStatusCode(201);
    }
}
