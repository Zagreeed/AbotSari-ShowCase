<?php

namespace App\Http\Controllers;

use App\Http\Resources\ParcelResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class BookingParcelController extends Controller
{
    public function __invoke(Request $request, int $booking): AnonymousResourceCollection
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->with(['parcels.deferredCodRecord', 'parcels.courierSettlement'])->findOrFail($booking);
        Gate::authorize('view', $model);

        return ParcelResource::collection($model->parcels);
    }
}
