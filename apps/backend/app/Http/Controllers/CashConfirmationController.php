<?php

namespace App\Http\Controllers;

use App\Actions\Payment\ConfirmCashBookingPayment;
use App\Http\Requests\Payment\ConfirmCashBookingPaymentRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Support\Facades\Gate;

final class CashConfirmationController extends Controller
{
    #[Response(
        status: 409,
        description: 'The payment window closed or the booking no longer takes a cash confirmation.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Cash confirmation is no longer available.', 'errors' => ['domain' => ['PAYMENT_DEADLINE_EXPIRED']]]],
    )]
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this cash confirmation.', required: true, type: 'string', infer: false)]
    public function __invoke(ConfirmCashBookingPaymentRequest $request, int $booking, ConfirmCashBookingPayment $action): BookingResource
    {
        $owner = $request->user()->storeOwnerProfile;
        abort_unless($owner, 403);
        $model = Booking::query()
            ->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $owner->id))
            ->with('store')
            ->findOrFail($booking);
        Gate::authorize('fulfil', $model);

        return new BookingResource($action->handle($owner, $model, $request->input('submitted_amount'), $request->validated('allocations'), $request->idempotencyKey()));
    }
}
