<?php

namespace App\Http\Controllers;

use App\Actions\Payment\SubmitServiceFeePayment;
use App\Enums\PaymentStatus;
use App\Http\Requests\Payment\PaymentReferenceIndexRequest;
use App\Http\Requests\Payment\SubmitPaymentReferenceRequest;
use App\Http\Resources\PaymentReferenceResource;
use App\Models\Booking;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class PaymentReferenceController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this payment submission.', required: true, type: 'string', infer: false)]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function store(SubmitPaymentReferenceRequest $request, int $booking, SubmitServiceFeePayment $action): JsonResponse
    {
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile->id)->findOrFail($booking);
        Gate::authorize('updateAsShopper', $model);
        $payment = $action->handle(
            $request->user(),
            $model,
            $request->input('payment_method'),
            $request->input('external_reference'),
            $request->file('proof'),
            $request->input('submitted_amount'),
            $request->validated('allocations'),
            $request->idempotencyKey(),
        );

        return (new PaymentReferenceResource($payment))->response()->setStatusCode(201);
    }

    public function index(PaymentReferenceIndexRequest $request, int $booking): AnonymousResourceCollection
    {
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        Gate::authorize('view', $model);
        $query = $model->paymentReferences()->whereIn('purpose', ['service_fee', 'booking_payment', 'adjustment', 'refund'])
            ->where('status', '!=', PaymentStatus::Superseded)
            ->with(['allocationIntents', 'allocations', 'adjustments']);
        $query->when($request->validated('status'), fn ($references, $status) => $references->where('status', $status));

        return PaymentReferenceResource::collection($query->latest()->paginate($request->integer('per_page', 15))->withQueryString());
    }
}
