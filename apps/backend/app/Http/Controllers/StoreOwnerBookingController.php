<?php

namespace App\Http\Controllers;

use App\Http\Requests\Booking\BookingIndexRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class StoreOwnerBookingController extends Controller
{
    public function index(BookingIndexRequest $request): AnonymousResourceCollection
    {
        $owner = $request->user()->storeOwnerProfile;
        abort_unless($owner, 403);
        $query = $request->filter(Booking::query()->whereHas('store', fn ($q) => $q->where('store_owner_profile_id', $owner->id))
            ->with(['store:id,name,barangay,city,store_owner_profile_id', 'shopper.user:id,first_name,last_name', 'parcels.deferredCodRecord', 'parcels.courierSettlement', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences', 'paymentAdjustments.obligations.allocations', 'paymentAdjustments.evidence', 'paymentDisputes.evidence']));

        return BookingResource::collection($query->paginate($request->validated('per_page') ?? 15)->withQueryString());
    }

    public function show(BookingIndexRequest $request, int $booking): BookingResource
    {
        $model = $this->owned($request, $booking);
        Gate::authorize('view', $model);

        return new BookingResource($model);
    }

    private function owned(BookingIndexRequest $request, int $id): Booking
    {
        $owner = $request->user()->storeOwnerProfile;
        abort_unless($owner, 403);

        return Booking::query()->whereHas('store', fn ($q) => $q->where('store_owner_profile_id', $owner->id))
            ->with(['store:id,name,barangay,city,store_owner_profile_id', 'store.settings', 'shopper.user:id,first_name,last_name', 'parcels.deferredCodRecord', 'parcels.courierSettlement', 'parcels.latestIssue', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences', 'paymentAdjustments.obligations.allocations', 'paymentAdjustments.evidence', 'paymentDisputes.evidence'])->findOrFail($id);
    }
}
