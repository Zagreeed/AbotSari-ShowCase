<?php

namespace App\Http\Controllers;

use App\Actions\CourierSettlement\RecordCourierPayment;
use App\Actions\CourierSettlement\RecordCourierRecovery;
use App\Actions\CourierSettlement\RecordCourierRefusal;
use App\Actions\CourierSettlement\RecordCourierReversal;
use App\Http\Requests\CourierSettlement\CourierSettlementPaymentRequest;
use App\Http\Requests\CourierSettlement\CourierSettlementReasonRequest;
use App\Http\Resources\CourierSettlementResource;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\CourierSettlementEvent;
use App\Models\Parcel;
use App\Services\Files\PrivateFileResponse;
use App\Services\OwnedStoreService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class CourierSettlementController extends Controller
{
    public function __construct(private readonly OwnedStoreService $stores, private PrivateFileResponse $files) {}

    public function shopperShow(Request $request, int $booking, int $parcel): CourierSettlementResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->with('store')->findOrFail($booking);
        Gate::authorize('view', $model);
        $parcelModel = $model->parcels()->with(['courierSettlement.events', 'booking.store'])->findOrFail($parcel);

        return new CourierSettlementResource($this->settlementFor($parcelModel));
    }

    public function ownerShow(Request $request, int $booking, int $parcel): CourierSettlementResource
    {
        [$model, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, ['store']);
        Gate::authorize('fulfil', $model);
        $parcelModel->load(['courierSettlement.events', 'booking.store']);

        return new CourierSettlementResource($this->settlementFor($parcelModel));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[ApiResponse(
        status: 409,
        description: 'The courier payment cannot be recorded.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Courier payment cannot be recorded in the current state.', 'errors' => ['domain' => ['COURIER_SETTLEMENT_INVALID_TRANSITION']]], ['message' => 'The actual COD amount requires an approved, fully reconciled, undisputed matching adjustment.', 'errors' => ['domain' => ['COURIER_SETTLEMENT_AMOUNT_MISMATCH']]]],
    )]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function payment(CourierSettlementPaymentRequest $request, int $booking, int $parcel, RecordCourierPayment $action): JsonResponse
    {
        [$model, $parcelModel] = $this->ownerParcel($request, $booking, $parcel);

        return (new CourierSettlementResource($action->handle($request->user()->storeOwnerProfile, $model, $parcelModel, $request->validated('actual_cod_amount'), $request->validated('notes'), $request->file('evidence'), $request->idempotencyKey())))->response()->setStatusCode(200);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function refusal(CourierSettlementReasonRequest $request, int $booking, int $parcel, RecordCourierRefusal $action): JsonResponse
    {
        [$model, $parcelModel] = $this->ownerParcel($request, $booking, $parcel);

        return (new CourierSettlementResource($action->handle($request->user()->storeOwnerProfile, $model, $parcelModel, $request->validated('reason'), $request->file('evidence'), $request->idempotencyKey())))->response()->setStatusCode(200);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function reversal(CourierSettlementReasonRequest $request, int $booking, int $parcel, RecordCourierReversal $action): JsonResponse
    {
        [$model, $parcelModel] = $this->ownerParcel($request, $booking, $parcel);

        return (new CourierSettlementResource($action->handle($request->user()->storeOwnerProfile, $model, $parcelModel, $request->validated('reason'), $request->file('evidence'), $request->idempotencyKey())))->response()->setStatusCode(200);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function recovery(CourierSettlementReasonRequest $request, int $booking, int $parcel, RecordCourierRecovery $action): JsonResponse
    {
        [$model, $parcelModel] = $this->ownerParcel($request, $booking, $parcel);

        return (new CourierSettlementResource($action->handle($request->user()->storeOwnerProfile, $model, $parcelModel, $request->validated('reason'), $request->file('evidence'), $request->idempotencyKey())))->response()->setStatusCode(200);
    }

    #[ApiResponse(200, 'Authorized private courier-settlement evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function evidence(Request $request, int $settlement, int $event): StreamedResponse
    {
        $model = CourierSettlement::query()->with(['parcel.booking.store', 'events.evidenceFile'])->findOrFail($settlement);
        Gate::authorize('viewEvidence', $model);
        /** @var CourierSettlementEvent $record */
        $record = $model->events->firstWhere('id', $event);
        abort_unless($record?->evidenceFile, 404);
        $file = $record->evidenceFile;

        return $this->files->inline($file);
    }

    /** @return array{Booking, Parcel} */
    private function ownerParcel(Request $request, int $booking, int $parcel): array
    {
        [$model, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, ['store.settings', 'shopper.user']);
        Gate::authorize('fulfil', $model);

        return [$model, $parcelModel];
    }

    private function settlementFor(Parcel $parcel): CourierSettlement
    {
        if ($parcel->courierSettlement) {
            $parcel->courierSettlement->setRelation('parcel', $parcel);

            return $parcel->courierSettlement;
        }
        $settlement = new CourierSettlement(['parcel_id' => $parcel->id]);
        $settlement->setRelation('parcel', $parcel);

        return $settlement;
    }
}
