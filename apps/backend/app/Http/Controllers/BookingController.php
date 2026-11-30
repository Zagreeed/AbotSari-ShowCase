<?php

namespace App\Http\Controllers;

use App\Http\Requests\Booking\BookingIndexRequest;
use App\Http\Requests\Booking\CreateBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\Booking\BookingCreationService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class BookingController extends Controller
{
    public function __construct(private readonly BookingCreationService $service) {}

    public function index(BookingIndexRequest $request): AnonymousResourceCollection
    {
        abort_unless($request->user()->shopperProfile, 403);
        $query = $request->filter($request->user()->shopperProfile->bookings()->with(['store:id,name,address,barangay,city,store_owner_profile_id', 'parcels.deferredCodRecord', 'parcels.courierSettlement', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences', 'paymentAdjustments.obligations.allocations', 'paymentAdjustments.evidence', 'paymentDisputes.evidence']));

        return BookingResource::collection($query->paginate($request->validated('per_page') ?? 15)->withQueryString());
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function store(CreateBookingRequest $request): JsonResponse
    {
        return (new BookingResource($this->service->create($request->user()->shopperProfile, $request->toData())))->response()->setStatusCode(201);
    }

    public function show(BookingIndexRequest $request, int $booking): BookingResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $this->shopperBooking($request, $booking);
        Gate::authorize('view', $model);

        return new BookingResource($model);
    }

    private function shopperBooking(BookingIndexRequest $request, int $id): Booking
    {
        return $request->user()->shopperProfile->bookings()->with(['store:id,name,address,barangay,city,store_owner_profile_id', 'parcels.deferredCodRecord', 'parcels.courierSettlement', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences', 'paymentAdjustments.obligations.allocations', 'paymentAdjustments.evidence', 'paymentDisputes.evidence', 'rating.shopper.user:id,first_name,last_name'])->findOrFail($id);
    }
}
