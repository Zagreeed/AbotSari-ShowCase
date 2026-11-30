<?php

namespace App\Http\Controllers;

use App\Actions\DeferredCod\ConfirmDeferredCodReimbursement;
use App\Actions\DeferredCod\MarkDeferredCodDefaulted;
use App\Actions\DeferredCod\MarkDeferredCodPaid;
use App\Actions\DeferredCod\RequestDeferredCod;
use App\Actions\DeferredCod\SubmitReimbursementReference;
use App\Enums\PaymentMethod;
use App\Http\Requests\Booking\ConfirmReimbursementRequest;
use App\Http\Requests\Booking\DefaultDeferredCodRequest;
use App\Http\Requests\Booking\DeferredCodIndexRequest;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Requests\Booking\ReimbursementReferenceRequest;
use App\Http\Resources\DeferredCodResource;
use App\Http\Resources\PaymentReferenceResource;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Services\OwnedStoreService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class DeferredCodController extends Controller
{
    public function __construct(private readonly OwnedStoreService $stores) {}

    public function ownerIndex(DeferredCodIndexRequest $request): AnonymousResourceCollection
    {
        $ownerId = $request->user()->storeOwnerProfile->id;
        $query = DeferredCodRecord::query()
            ->whereHas('parcel.booking.store', fn ($builder) => $builder->where('store_owner_profile_id', $ownerId))
            ->with(['parcel.booking.shopper.user', 'parcel.booking.store', 'parcel.booking.paymentReceiverSnapshots', 'parcel.paymentObligations.allocations'])
            ->latest('id');
        if ($request->filled('status')) {
            $query->where('status', $request->validated('status'));
        }
        if ($request->boolean('overdue')) {
            $query->where('status', 'paid_by_store')->where('reimbursement_due_at', '<=', now());
        }

        return DeferredCodResource::collection($query->paginate($request->integer('per_page', 15))->withQueryString());
    }

    public function ownerShow(Request $request, int $booking, int $parcel): DeferredCodResource
    {
        [$bookingModel, $parcelModel] = $this->stores->bookingParcel(
            $request->user(),
            $booking,
            $parcel,
            ['store.owner.user', 'shopper.user'],
        );
        Gate::authorize('fulfil', $bookingModel);

        return new DeferredCodResource($parcelModel->deferredCodRecord()->firstOrFail());
    }

    public function show(Request $request, int $booking, int $parcel): DeferredCodResource
    {
        [$bookingModel, $parcelModel] = $this->shopperParcel($request, $booking, $parcel);
        Gate::authorize('view', $bookingModel);

        return new DeferredCodResource($parcelModel->deferredCodRecord()->firstOrFail());
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function request(IdempotentRequest $request, int $booking, int $parcel, RequestDeferredCod $action): DeferredCodResource
    {
        [$bookingModel, $parcelModel] = $this->shopperParcel($request, $booking, $parcel);
        Gate::authorize('updateAsShopper', $bookingModel);

        return new DeferredCodResource($action->handle($request->user(), $bookingModel, $parcelModel, $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function reimbursementReference(ReimbursementReferenceRequest $request, int $booking, int $parcel, SubmitReimbursementReference $action): PaymentReferenceResource
    {
        [$bookingModel, $parcelModel] = $this->shopperParcel($request, $booking, $parcel);
        Gate::authorize('updateAsShopper', $bookingModel);

        return new PaymentReferenceResource($action->handle($request->user(), $bookingModel, $parcelModel, PaymentMethod::from($request->validated('payment_method')), $request->validated('external_reference'), $request->file('proof'), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function markPaid(IdempotentRequest $request, int $booking, int $parcel, MarkDeferredCodPaid $action): DeferredCodResource
    {
        $owner = $request->user()->storeOwnerProfile;
        [$bookingModel, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, ['store.owner.user', 'shopper.user']);
        Gate::authorize('fulfil', $bookingModel);

        return new DeferredCodResource($action->handle($owner, $bookingModel, $parcelModel, $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function confirmReimbursement(ConfirmReimbursementRequest $request, int $booking, int $parcel, ConfirmDeferredCodReimbursement $action): DeferredCodResource
    {
        $owner = $request->user()->storeOwnerProfile;
        [$bookingModel, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, ['store.owner.user', 'shopper.user']);
        Gate::authorize('fulfil', $bookingModel);

        return new DeferredCodResource($action->handle($owner, $bookingModel, $parcelModel, PaymentMethod::from($request->validated('payment_method')), $request->validated('external_reference'), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function markDefaulted(DefaultDeferredCodRequest $request, int $booking, int $parcel, MarkDeferredCodDefaulted $action): DeferredCodResource
    {
        $owner = $request->user()->storeOwnerProfile;
        [$bookingModel, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, ['store.owner.user', 'shopper.user']);
        Gate::authorize('fulfil', $bookingModel);

        return new DeferredCodResource($action->handle($owner, $bookingModel, $parcelModel, $request->validated('reason'), $request->idempotencyKey()));
    }

    /** @return array{Booking, Parcel} */
    private function shopperParcel(Request $request, int $booking, int $parcel): array
    {
        abort_unless($request->user()->shopperProfile, 403);
        $bookingModel = $request->user()->shopperProfile->bookings()->with(['store.owner.user'])->findOrFail($booking);

        return [$bookingModel, $bookingModel->parcels()->findOrFail($parcel)];
    }
}
