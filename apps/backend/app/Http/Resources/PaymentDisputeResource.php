<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class PaymentDisputeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_id' => (int) $this->booking_id,
            'parcel_id' => $this->parcel_id ? (int) $this->parcel_id : null,
            'payment_obligation_id' => $this->payment_obligation_id ? (int) $this->payment_obligation_id : null,
            'payment_adjustment_id' => $this->payment_adjustment_id ? (int) $this->payment_adjustment_id : null,
            'courier_settlement_id' => $this->courier_settlement_id ? (int) $this->courier_settlement_id : null,
            'status' => $this->status->value,
            'affected_transition' => $this->affected_transition->value,
            'summary' => $this->summary,
            'resolution_notes' => $this->resolution_notes,
            'resolution_disposition' => $this->resolution_disposition?->value,
            'evidence' => $this->whenLoaded('evidence', fn () => $this->evidence->map(fn ($item): array => [
                'id' => (int) $item->id,
                'submitted_by_user_id' => (int) $item->submitted_by_user_id,
                'submitted_at' => $item->submitted_at?->toIso8601String(),
            ])->values()),
            'opened_at' => $this->opened_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
        ];
    }
}
