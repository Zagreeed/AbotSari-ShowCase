<?php

namespace App\Http\Controllers;

use App\Http\Resources\PaymentObligationResource;
use App\Models\Booking;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

final class BookingPaymentObligationController extends Controller
{
    public function __invoke(Request $request, int $booking): AnonymousResourceCollection
    {
        $shopperId = $request->user()->shopperProfile?->id;
        $ownerId = $request->user()->storeOwnerProfile?->id;
        abort_unless($shopperId || $ownerId, 403);
        $model = Booking::query()->where(function ($query) use ($shopperId, $ownerId): void {
            if ($shopperId) {
                $query->where('shopper_profile_id', $shopperId);
            }
            if ($ownerId) {
                $method = $shopperId ? 'orWhereHas' : 'whereHas';
                $query->{$method}('store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId));
            }
        })->with('store')->findOrFail($booking);
        Gate::authorize('view', $model);

        return PaymentObligationResource::collection($model->paymentObligations()->with('allocations')->orderBy('id')->get());
    }
}
