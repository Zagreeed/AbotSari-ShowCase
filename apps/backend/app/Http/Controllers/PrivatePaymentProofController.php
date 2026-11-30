<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\PaymentReference;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrivatePaymentProofController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[ApiResponse(200, 'Authorized private payment-proof stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function shopper(Request $request, int $booking, int $paymentReference): StreamedResponse
    {
        $bookingModel = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        Gate::authorize('view', $bookingModel);
        $payment = $bookingModel->paymentReferences()->with('proofFile')->findOrFail($paymentReference);

        return $this->stream($payment);
    }

    #[ApiResponse(200, 'Authorized private payment-proof stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function owner(Request $request, int $paymentReference): StreamedResponse
    {
        $ownerId = $request->user()->storeOwnerProfile?->id;
        abort_unless($ownerId, 403);
        $payment = PaymentReference::query()->whereHas('booking.store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId))->with('proofFile')->findOrFail($paymentReference);
        Gate::authorize('view', $payment);

        return $this->stream($payment);
    }

    private function stream(PaymentReference $payment): StreamedResponse
    {
        $file = $payment->proofFile;
        abort_unless($file, 404);

        return $this->files->inline($file);
    }
}
