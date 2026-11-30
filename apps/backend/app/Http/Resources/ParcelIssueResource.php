<?php

namespace App\Http\Resources;

use App\Models\ParcelIssue;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ParcelIssue */
class ParcelIssueResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'parcel_id' => (int) $this->parcel_id,
            'booking_id' => (int) $this->booking_id,
            'store_id' => (int) $this->store_id,
            'type' => $this->type->value,
            'presented_reference' => $this->presented_reference,
            'details' => $this->details,
            'has_evidence' => $this->evidence_file_id !== null,
            'reported_by_user_id' => (int) $this->reported_by_user_id,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
