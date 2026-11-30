<?php

namespace App\Http\Controllers;

use App\Actions\Payment\AppendPaymentDisputeEvidence;
use App\Actions\Payment\OpenPaymentDispute;
use App\Enums\PaymentTransition;
use App\Http\Requests\Payment\AppendPaymentDisputeEvidenceRequest;
use App\Http\Requests\Payment\OpenPaymentDisputeRequest;
use App\Http\Resources\PaymentDisputeResource;
use App\Models\Booking;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class PaymentDisputeController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this dispute opening.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function shopperOpen(OpenPaymentDisputeRequest $request, int $booking, OpenPaymentDispute $action): JsonResponse
    {
        return $this->open($request, $this->shopperBooking($request, $booking), $action);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this dispute opening.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function ownerOpen(OpenPaymentDisputeRequest $request, int $booking, OpenPaymentDispute $action): JsonResponse
    {
        return $this->open($request, $this->ownerBooking($request, $booking), $action);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this evidence append.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function shopperAppend(AppendPaymentDisputeEvidenceRequest $request, int $booking, int $dispute, AppendPaymentDisputeEvidence $action): JsonResponse
    {
        return $this->append($request, $this->shopperBooking($request, $booking), $dispute, $action);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this evidence append.', required: true, type: 'string', infer: false)]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function ownerAppend(AppendPaymentDisputeEvidenceRequest $request, int $booking, int $dispute, AppendPaymentDisputeEvidence $action): JsonResponse
    {
        return $this->append($request, $this->ownerBooking($request, $booking), $dispute, $action);
    }

    #[ApiResponse(200, 'Authorized private dispute-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function shopperEvidence(Request $request, int $booking, int $dispute, int $evidence): StreamedResponse
    {
        return $this->stream($this->shopperBooking($request, $booking), $dispute, $evidence);
    }

    #[ApiResponse(200, 'Authorized private dispute-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function ownerEvidence(Request $request, int $booking, int $dispute, int $evidence): StreamedResponse
    {
        return $this->stream($this->ownerBooking($request, $booking), $dispute, $evidence);
    }

    private function open(OpenPaymentDisputeRequest $request, Booking $booking, OpenPaymentDispute $action): JsonResponse
    {
        $dispute = $action->handle(
            $request->user(), $booking, PaymentTransition::from($request->string('affected_transition')->toString()),
            $request->string('summary')->toString(), $request->safe()->only(['parcel_id', 'payment_obligation_id', 'payment_adjustment_id']),
            $request->file('evidence'), $request->idempotencyKey(),
        );

        return (new PaymentDisputeResource($dispute))->response()->setStatusCode(201);
    }

    private function append(AppendPaymentDisputeEvidenceRequest $request, Booking $booking, int $dispute, AppendPaymentDisputeEvidence $action): JsonResponse
    {
        $record = $booking->paymentDisputes()->findOrFail($dispute);
        $evidence = $action->handle($request->user(), $record, $request->file('evidence'), $request->idempotencyKey());

        return response()->json(['data' => ['id' => (int) $evidence->id, 'submitted_at' => $evidence->submitted_at?->toIso8601String()]], 201);
    }

    private function stream(Booking $booking, int $dispute, int $evidence): StreamedResponse
    {
        $record = $booking->paymentDisputes()->findOrFail($dispute);
        $item = $record->evidence()->with('privateFile')->findOrFail($evidence);
        $file = $item->privateFile;

        return $this->files->inline($file);
    }

    private function shopperBooking(Request $request, int $booking): Booking
    {
        return Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
    }

    private function ownerBooking(Request $request, int $booking): Booking
    {
        return Booking::query()->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $request->user()->storeOwnerProfile?->id))->findOrFail($booking);
    }
}
