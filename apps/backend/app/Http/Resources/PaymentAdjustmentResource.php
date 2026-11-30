<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class PaymentAdjustmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_id' => (int) $this->booking_id,
            'parcel_id' => $this->parcel_id ? (int) $this->parcel_id : null,
            'payment_reference_id' => $this->payment_reference_id ? (int) $this->payment_reference_id : null,
            'type' => $this->adjustment_type->value,
            'status' => $this->status->value,
            'expected_amount' => $this->expected_amount,
            'submitted_amount' => $this->submitted_amount,
            'variance_amount' => $this->variance_amount,
            'original_cod_amount' => $this->original_cod_amount,
            'revised_cod_amount' => $this->revised_cod_amount,
            'revised_digital_cod_amount' => $this->revised_digital_cod_amount,
            'revised_cash_cod_amount' => $this->revised_cash_cod_amount,
            'revised_conversion_rate' => $this->revised_conversion_rate,
            'revised_conversion_fee' => $this->revised_conversion_fee,
            'reason' => $this->reason,
            'evidence_count' => $this->relationLoaded('evidence') ? $this->evidence->count() : null,
            'evidence' => $this->whenLoaded('evidence', fn () => $this->evidence->map(fn ($item): array => [
                'id' => (int) $item->id,
                'submitted_by_user_id' => (int) $item->submitted_by_user_id,
                'submitted_at' => $item->submitted_at?->toIso8601String(),
            ])->values()),
            'obligations' => PaymentObligationResource::collection($this->whenLoaded('obligations')),
            'proposed_at' => $this->proposed_at?->toIso8601String(),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
        ];
    }
}
