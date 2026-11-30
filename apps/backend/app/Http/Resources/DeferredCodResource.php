<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DeferredCodResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $this->resource->loadMissing(['parcel.booking.paymentReceiverSnapshots', 'parcel.paymentObligations.allocations']);

        return [
            'id' => (int) $this->id, 'parcel_id' => (int) $this->parcel_id, 'cod_amount' => $this->cod_amount, 'max_coverage' => $this->max_coverage,
            'status' => $this->status->value, 'requested_at' => $this->requested_at?->toIso8601String(),
            'accepted_at' => $this->accepted_at?->toIso8601String(), 'paid_by_store_at' => $this->paid_by_store_at?->toIso8601String(),
            'reimbursement_due_at' => $this->reimbursement_due_at?->toIso8601String(),
            'is_overdue' => (bool) ($this->status->value === 'paid_by_store' && $this->reimbursement_due_at?->isPast() === true),
            'reimbursed_at' => $this->reimbursed_at?->toIso8601String(),
            'defaulted_at' => $this->defaulted_at?->toIso8601String(),
            'default_reason' => $this->default_reason,
            'reimbursement_breakdown' => new DeferredCodReimbursementBreakdownResource($this->resource),
        ];
    }

    public function withResponse(Request $request, $response): void
    {
        $response->headers->set('Cache-Control', 'no-store');
    }
}
