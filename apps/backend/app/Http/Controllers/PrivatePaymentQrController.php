<?php

namespace App\Http\Controllers;

use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrivatePaymentQrController extends Controller
{
    #[ApiResponse(200, 'Authorized acceptance-snapshotted payment QR image.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(Request $request, int $booking, string $provider, PrivateFileResponse $files): StreamedResponse
    {
        abort_unless($request->user()?->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->findOrFail($booking);
        Gate::authorize('view', $model);
        abort_unless($model->accepted_at, 404);
        $receiver = $model->paymentReceiverSnapshots()->where('provider', $provider)->with('privateQrFile')->firstOrFail();
        abort_unless($receiver->privateQrFile, 404);

        return $files->inline($receiver->privateQrFile);
    }
}
