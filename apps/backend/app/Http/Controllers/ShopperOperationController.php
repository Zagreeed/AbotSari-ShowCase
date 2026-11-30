<?php

namespace App\Http\Controllers;

use App\Actions\Support\RunIdempotently;
use App\Enums\IdempotencyStatus;
use App\Http\Requests\Booking\ShopperOperationRequest;
use App\Http\Resources\ShopperOperationResource;
use App\Models\Booking;
use App\Models\IdempotencyKey;
use App\Models\PaymentReference;

class ShopperOperationController extends Controller
{
    public function close(ShopperOperationRequest $request, RunIdempotently $idempotency): ShopperOperationResource
    {
        $idempotency->closeUnknown($request->user(), $request->validated('scope'), $request->validated('key'));

        return $this->__invoke($request);
    }

    public function __invoke(ShopperOperationRequest $request): ShopperOperationResource
    {
        $record = IdempotencyKey::query()->where('user_id', $request->user()->id)
            ->where('scope', $request->validated('scope'))->where('key', $request->validated('key'))->first();
        $result = ['status' => 'unknown', 'booking_id' => null, 'payment_reference_id' => null];
        if ($record?->status === IdempotencyStatus::Failed && $record->response_code === 410) {
            $result['status'] = 'closed';
        }
        if ($record?->status === IdempotencyStatus::Processing) {
            $result['status'] = 'processing';
        }
        if ($record?->status === IdempotencyStatus::Completed && $record->response_body) {
            $reference = json_decode($record->response_body, true, flags: JSON_THROW_ON_ERROR);
            $payment = ($reference['model'] ?? null) === PaymentReference::class
                ? PaymentReference::query()->find($reference['id']) : null;
            $bookingId = ($reference['model'] ?? null) === Booking::class ? $reference['id'] : $payment?->booking_id;
            $booking = $request->user()->shopperProfile->bookings()->find($bookingId);
            if ($booking) {
                $result = ['status' => 'completed', 'booking_id' => $booking->id, 'payment_reference_id' => $payment?->id];
            }
        }

        return new ShopperOperationResource($result);
    }
}
