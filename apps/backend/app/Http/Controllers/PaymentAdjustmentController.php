<?php

namespace App\Http\Controllers;

use App\Actions\Payment\ApproveActualCodAdjustment;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Resources\PaymentAdjustmentResource;
use App\Models\Booking;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class PaymentAdjustmentController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this adjustment approval.', required: true, type: 'string', infer: false)]
    public function approve(IdempotentRequest $request, int $booking, int $adjustment, ApproveActualCodAdjustment $action): PaymentAdjustmentResource
    {
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        $record = $model->paymentAdjustments()->findOrFail($adjustment);

        return new PaymentAdjustmentResource($action->handle($request->user(), $model, $record, $request->idempotencyKey()));
    }

    #[ApiResponse(200, 'Authorized private adjustment-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function evidence(Request $request, int $booking, int $adjustment, int $evidence): StreamedResponse
    {
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        $item = $model->paymentAdjustments()->findOrFail($adjustment)->evidence()->with('privateFile')->findOrFail($evidence);
        $file = $item->privateFile;

        return $this->files->inline($file);
    }
}
