<?php

namespace App\Http\Controllers;

use App\Http\Requests\Booking\BookingQrPreviewRequest;
use App\Services\Booking\BookingCredentialService;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;

final class StoreOwnerBookingQrPreviewController extends Controller
{
    #[Response(429, 'More than 30 booking-QR scans in a minute for this owner, or 60 for this network.')]
    public function __invoke(BookingQrPreviewRequest $request, BookingCredentialService $credentials): JsonResponse
    {
        $booking = $credentials->preview(
            $request->user()->storeOwnerProfile,
            $request->string('booking_qr')->toString(),
            $request->ip(),
            $request->userAgent(),
        );

        if ($booking === null) {
            return response()->json(['data' => ['valid' => false]])->header('Cache-Control', 'no-store');
        }

        return response()->json(['data' => [
            'valid' => true,
            'booking_id' => (int) $booking->id,
            'booking_type' => $booking->booking_type->value,
            'parcel_count' => $booking->parcels()->count(),
            'service_fee' => $booking->service_fee,
            'currency' => $booking->currency,
        ]])->header('Cache-Control', 'no-store');
    }
}
