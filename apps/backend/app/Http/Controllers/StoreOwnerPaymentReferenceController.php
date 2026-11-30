<?php

namespace App\Http\Controllers;

use App\Actions\Payment\ConfirmServiceFeePayment;
use App\Actions\Payment\RejectServiceFeePayment;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Requests\Payment\RejectPaymentReferenceRequest;
use App\Http\Requests\Payment\StoreOwnerPaymentReferenceIndexRequest;
use App\Http\Resources\PaymentReferenceResource;
use App\Models\PaymentReference;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class StoreOwnerPaymentReferenceController extends Controller
{
    public function index(StoreOwnerPaymentReferenceIndexRequest $request): AnonymousResourceCollection
    {
        $owner = $request->user()->storeOwnerProfile;
        abort_unless($owner, 403);
        $query = PaymentReference::query()->whereIn('purpose', ['service_fee', 'booking_payment', 'adjustment', 'refund'])
            ->whereHas('booking.store', fn ($stores) => $stores->where('store_owner_profile_id', $owner->id))
            ->with(['booking:id,store_id,shopper_profile_id', 'proofFile', 'allocationIntents', 'allocations', 'adjustments'])
            ->latest('submitted_at');
        if ($request->filled('booking_id')) {
            $query->where('booking_id', $request->integer('booking_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        } else {
            $query->whereIn('status', ['submitted', 'cash_due']);
        }

        return PaymentReferenceResource::collection($query->paginate($request->integer('per_page', 15))->withQueryString());
    }

    public function show(Request $request, int $paymentReference): PaymentReferenceResource
    {
        $payment = $this->owned($request->user()->storeOwnerProfile?->id, $paymentReference);
        Gate::authorize('view', $payment);

        return new PaymentReferenceResource($payment);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this confirmation.', required: true, type: 'string', infer: false)]
    public function confirm(IdempotentRequest $request, int $paymentReference, ConfirmServiceFeePayment $action): PaymentReferenceResource
    {
        $payment = $this->owned($request->user()->storeOwnerProfile?->id, $paymentReference);
        Gate::authorize('review', $payment);

        return new PaymentReferenceResource($action->handle($request->user(), $payment, $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this rejection.', required: true, type: 'string', infer: false)]
    public function reject(RejectPaymentReferenceRequest $request, int $paymentReference, RejectServiceFeePayment $action): PaymentReferenceResource
    {
        $payment = $this->owned($request->user()->storeOwnerProfile?->id, $paymentReference);
        Gate::authorize('review', $payment);

        return new PaymentReferenceResource($action->handle($request->user(), $payment, $request->string('reason')->toString(), $request->idempotencyKey()));
    }

    private function owned(?int $ownerId, int $id): PaymentReference
    {
        abort_unless($ownerId, 403);

        return PaymentReference::query()->whereIn('purpose', ['service_fee', 'booking_payment', 'adjustment', 'refund'])
            ->whereHas('booking.store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId))
            ->with(['booking', 'proofFile', 'allocationIntents', 'allocations', 'adjustments'])->findOrFail($id);
    }
}
