<?php

namespace App\Http\Controllers;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Models\Parcel;
use App\Services\OwnedStoreService;
use App\Services\StoreCreditBalanceService;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StoreOwnerDashboardController extends Controller
{
    #[Response(type: 'array{data: array{pending_requests: int, payment_required_bookings: int, active_bookings: int, pending_parcels: int, held_parcels: int, credits: array{credit_balance: int, reserved_credits: int, available_credits: int}, next_response_deadline_at: string|null, next_payment_deadline_at: string|null, next_reservation_deadline_at: string|null}}')]
    public function __invoke(Request $request, OwnedStoreService $stores, StoreCreditBalanceService $credits): JsonResponse
    {
        $store = $stores->approved($request->user(), ['settings']);
        // A pending Walk-In is decided only by scanning the shopper's QR at the counter, so it is not a request to answer.
        $pending = $store->bookings()->where('status', BookingStatus::Pending)->whereNot('booking_type', BookingType::WalkIn);
        $paymentRequired = $store->bookings()->where('status', BookingStatus::PaymentRequired);
        $active = $store->bookings()->where('status', BookingStatus::Active);

        return response()->json(['data' => [
            'pending_requests' => (clone $pending)->count(),
            'payment_required_bookings' => (clone $paymentRequired)->count(),
            'active_bookings' => (clone $active)->count(),
            // Pending parcels of active bookings only. A declined, cancelled or unpaid booking's parcels are not on their way.
            'pending_parcels' => Parcel::query()->where('status', 'pending')->whereHas('booking', fn ($bookings) => $bookings->where('store_id', $store->id)->where('status', BookingStatus::Active->value))->count(),
            // Counted the same way as the Parcels cards (received parcels of active bookings), so the tally always matches them.
            'held_parcels' => Parcel::query()->where('status', 'received')->whereHas('booking', fn ($bookings) => $bookings->where('store_id', $store->id)->where('status', BookingStatus::Active->value))->count(),
            'credits' => $credits->for($store),
            'next_response_deadline_at' => (clone $pending)->whereNotNull('response_deadline_at')->min('response_deadline_at'),
            'next_payment_deadline_at' => (clone $paymentRequired)->whereNotNull('payment_due_at')->min('payment_due_at'),
            'next_reservation_deadline_at' => Parcel::query()->where('status', 'pending')->whereNotNull('reservation_expires_at')
                ->whereHas('booking', fn ($bookings) => $bookings->where('store_id', $store->id)->where('status', BookingStatus::Active->value))
                ->min('reservation_expires_at'),
        ]]);
    }
}
