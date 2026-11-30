<?php

namespace App\Http\Controllers;

use App\Actions\Payment\ConfirmClaimFeeCash;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Support\Facades\Gate;

final class ClaimFeeController extends Controller
{
    /** Record a claim-settled booking's cash service fee, collected at the counter on its own. */
    #[Response(
        status: 409,
        description: 'The booking has no claim-stage service fee waiting to be collected.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'No service fee is waiting to be collected at the counter.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]]],
    )]
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this cash confirmation.', required: true, type: 'string', infer: false)]
    public function __invoke(IdempotentRequest $request, int $booking, ConfirmClaimFeeCash $action): BookingResource
    {
        $owner = $request->user()->storeOwnerProfile;
        abort_unless($owner, 403);
        $model = Booking::query()
            ->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $owner->id))
            ->with('store')
            ->findOrFail($booking);
        Gate::authorize('fulfil', $model);

        return new BookingResource($action->handle($owner, $model, $request->idempotencyKey()));
    }
}
