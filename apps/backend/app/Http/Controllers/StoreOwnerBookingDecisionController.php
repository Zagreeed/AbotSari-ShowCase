<?php

namespace App\Http\Controllers;

use App\Actions\Booking\AcceptBooking;
use App\Actions\Booking\DeclineBooking;
use App\Http\Requests\Booking\BookingDecisionRequest;
use App\Http\Requests\Booking\DeclineBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\StoreOwnerProfile;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Support\Facades\Gate;

class StoreOwnerBookingDecisionController extends Controller
{
    #[Response(
        status: 409,
        description: 'The booking can no longer be accepted, or the store cannot hold it.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Only a pending booking may be accepted.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]], ['message' => 'The selected store has no remaining capacity.', 'errors' => ['domain' => ['CAPACITY_EXCEEDED']]], ['message' => 'The response window for this booking has expired.', 'errors' => ['domain' => ['BOOKING_RESPONSE_EXPIRED']]], ['message' => 'Every pre-scheduled parcel requires a delivery date before acceptance.', 'errors' => ['domain' => ['BOOKING_SCHEDULE_REQUIRED']]], ['message' => 'A required digital receiving account is unavailable.', 'errors' => ['domain' => ['PAYMENT_RECEIVER_UNAVAILABLE']]]],
    )]
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function accept(BookingDecisionRequest $request, int $booking, AcceptBooking $action): BookingResource
    {
        $owner = StoreOwnerProfile::query()->where('user_id', $request->user()->id)->first();
        abort_unless($owner, 403);
        $model = $this->owned($owner->id, $booking);
        Gate::authorize('fulfil', $model);

        return new BookingResource($action->handle($owner, $model, $request->idempotencyKey(), $request->input('booking_qr')));
    }

    #[Response(
        status: 409,
        description: 'The booking can no longer be declined.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Only a pending booking may be declined.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]]],
    )]
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function decline(DeclineBookingRequest $request, int $booking, DeclineBooking $action): BookingResource
    {
        $owner = StoreOwnerProfile::query()->where('user_id', $request->user()->id)->first();
        $model = $this->owned($owner?->id, $booking);
        Gate::authorize('fulfil', $model);

        return new BookingResource($action->handle($owner, $model, $request->validated('reason'), $request->idempotencyKey(), $request->input('booking_qr')));
    }

    private function owned(?int $ownerId, int $id): Booking
    {
        abort_unless($ownerId, 403);

        return Booking::query()->whereHas('store', fn ($q) => $q->where('store_owner_profile_id', $ownerId))->with(['store.owner.user', 'shopper.user', 'parcels.deferredCodRecord', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences'])->findOrFail($id);
    }
}
