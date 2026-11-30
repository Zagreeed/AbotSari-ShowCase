<?php

namespace App\Http\Controllers;

use App\Http\Requests\Parcel\ParcelIndexRequest;
use App\Http\Resources\ParcelResource;
use App\Models\Parcel;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class StoreOwnerParcelController extends Controller
{
    public function __invoke(ParcelIndexRequest $request): AnonymousResourceCollection
    {
        $ownerId = $request->user()->storeOwnerProfile->id;
        $query = Parcel::query()->whereHas('booking.store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId))
            ->whereHas('booking', fn ($bookings) => $bookings->where('status', 'active'))
            ->with(['booking:id,store_id,shopper_profile_id,status,booking_type', 'booking.shopper.user:id,first_name,last_name', 'deferredCodRecord', 'courierSettlement'])
            ->latest();
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        } else {
            $query->whereIn('status', ['pending', 'received']);
        }
        $query->when($request->input('tracking_number'), fn ($parcels, $tracking) => $parcels->where('tracking_number', 'like', '%'.$tracking.'%'));

        return ParcelResource::collection($query->paginate($request->integer('per_page', 15))->withQueryString());
    }
}
