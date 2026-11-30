<?php

namespace App\Http\Controllers;

use App\Actions\Payment\ProposeActualCodAdjustment;
use App\Http\Requests\Payment\ProposeActualCodAdjustmentRequest;
use App\Http\Resources\PaymentAdjustmentResource;
use App\Models\Booking;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class StoreOwnerPaymentAdjustmentController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this adjustment proposal.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(ProposeActualCodAdjustmentRequest $request, int $booking, int $parcel, ProposeActualCodAdjustment $action): JsonResponse
    {
        $owner = $request->user()->storeOwnerProfile;
        $model = Booking::query()->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $owner->id))->with('store')->findOrFail($booking);
        Gate::authorize('fulfil', $model);
        $parcelModel = $model->parcels()->findOrFail($parcel);
        $adjustment = $action->handle(
            $owner, $model, $parcelModel,
            $request->string('actual_cod_amount')->toString(),
            $request->string('revised_digital_cod_amount')->toString(),
            $request->string('revised_cash_cod_amount')->toString(),
            $request->string('reason')->toString(),
            $request->file('evidence'),
            $request->idempotencyKey(),
        );

        return (new PaymentAdjustmentResource($adjustment))->response()->setStatusCode(201);
    }

    #[ApiResponse(200, 'Authorized private adjustment-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function evidence(Request $request, int $booking, int $adjustment, int $evidence): StreamedResponse
    {
        $model = Booking::query()->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $request->user()->storeOwnerProfile?->id))->findOrFail($booking);
        $item = $model->paymentAdjustments()->findOrFail($adjustment)->evidence()->with('privateFile')->findOrFail($evidence);
        $file = $item->privateFile;

        return $this->files->inline($file);
    }
}
