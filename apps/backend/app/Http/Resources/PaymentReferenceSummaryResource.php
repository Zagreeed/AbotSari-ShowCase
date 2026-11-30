<?php

namespace App\Http\Resources;

use App\Models\PaymentReference;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The columns a booking list row needs from a payment reference. It reads no relations, so a
 * list of bookings can embed it without extra queries.
 *
 * @mixin PaymentReference
 */
class PaymentReferenceSummaryResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'payment_method' => $this->payment_method,
            'status' => $this->status,
            'amount' => $this->amount,
            'expected_amount' => $this->expected_amount,
            'proof_available' => $this->proof_file_id !== null,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
        ];
    }
}
