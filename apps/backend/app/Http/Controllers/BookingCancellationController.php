<?php

namespace App\Http\Controllers;

use App\Actions\Booking\CancelBooking;
use App\Http\Requests\Booking\ReasonRequest;
use App\Http\Resources\BookingResource;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Support\Facades\Gate;

class BookingCancellationController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function __invoke(ReasonRequest $request, int $booking, CancelBooking $action): BookingResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->with('store.owner.user')->findOrFail($booking);
        Gate::authorize('updateAsShopper', $model);

        return new BookingResource($action->handle($request->user(), $model, $request->validated('reason'), $request->idempotencyKey()));
    }
}
