<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CreditLedgerEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => (int) $this->id, 'entry_type' => $this->entry_type->value, 'delta' => (int) $this->delta, 'booking_id' => $this->booking_id ? (int) $this->booking_id : null, 'parcel_id' => $this->parcel_id ? (int) $this->parcel_id : null, 'occurred_at' => $this->occurred_at?->toIso8601String()];
    }
}
