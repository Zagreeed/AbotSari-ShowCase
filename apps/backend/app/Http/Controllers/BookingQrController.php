<?php

namespace App\Http\Controllers;

use App\Enums\BookingCredentialStatus;
use App\Enums\BookingType;
use App\Models\Booking;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class BookingQrController extends Controller
{
    public function __invoke(Request $request, int $booking): JsonResponse
    {
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        Gate::authorize('view', $model);
        abort_unless($model->booking_type === BookingType::WalkIn, 404);
        $credential = $model->bookingCredentials()->where('status', BookingCredentialStatus::Active)->where('expires_at', '>', now())->latest('generation')->firstOrFail();

        return response()->json(['data' => ['booking_qr' => $credential->encrypted_payload, 'expires_at' => $credential->expires_at->toIso8601String()]])->header('Cache-Control', 'no-store');
    }
}
