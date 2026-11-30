<?php

namespace App\Http\Controllers;

use App\Actions\Parcel\ReceiveParcel;
use App\Http\Requests\Booking\ReceiveParcelRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\StoreOwnerProfile;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Support\Facades\Gate;

class StoreOwnerParcelReceiptController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[Response(
        status: 409,
        description: 'The parcel cannot be received in its current state.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'The parcel reservation has expired.', 'errors' => ['domain' => ['BOOKING_RESPONSE_EXPIRED']]], ['message' => 'The store does not have enough parcel credits for this reservation.', 'errors' => ['domain' => ['PARCEL_CREDITS_EXHAUSTED']]], ['message' => 'The parcel is not eligible for receipt.', 'errors' => ['domain' => ['COURIER_SETTLEMENT_REQUIRED']]], ['message' => 'The parcel is not eligible for receipt.', 'errors' => ['domain' => ['PAYMENT_GATE_BLOCKED']]], ['message' => 'No capacity reservation exists for this booking.', 'errors' => ['domain' => ['CAPACITY_EXCEEDED']]], ['message' => 'This parcel cannot be received in its current state.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]], ['message' => 'The parcel does not have an active delivery reservation.', 'errors' => ['domain' => ['BOOKING_RESERVATION_INVALID']]]],
    )]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(ReceiveParcelRequest $request, int $booking, int $parcel, ReceiveParcel $action): BookingResource
    {
        $owner = StoreOwnerProfile::query()->where('user_id', $request->user()->id)->firstOrFail();
        $model = Booking::query()->whereHas('store', fn ($q) => $q->where('store_owner_profile_id', $owner->id))
            ->with(['store.owner.user', 'shopper.user', 'parcels.deferredCodRecord'])->findOrFail($booking);
        $parcelModel = $model->parcels()->findOrFail($parcel);
        Gate::authorize('receive', $parcelModel);

        return new BookingResource($action->handle($owner, $model, $parcelModel, $request->file('receipt_photo'), $request->idempotencyKey())
            ->loadMissing(['shopper.user', 'parcels.courierSettlement']));
    }
}
