<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminCreditLedgerEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            /** purchase_credit, parcel_debit, adjustment_credit, adjustment_debit, reversal or welcome_credit. */
            'entry_type' => $this->entry_type->value,
            /** Credits added (positive) or used (negative). */
            'delta' => (int) $this->delta,
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            /** @var int|null */
            'booking_id' => $this->booking_id === null ? null : (int) $this->booking_id,
            'purchase' => $this->purchase ? ['id' => (int) $this->purchase->id, 'plan_name' => (string) $this->purchase->plan_name] : null,
            'actor' => $this->actor ? ['id' => (int) $this->actor->id, 'name' => (string) $this->actor->name] : null,
            /** Head office adjustments only: goodwill, fix_mistake or promotion. */
            'why' => is_string($this->metadata['why'] ?? null) ? $this->metadata['why'] : null,
            /** Head office adjustments only. */
            'reason' => is_string($this->metadata['reason'] ?? null) ? $this->metadata['reason'] : null,
            /**
             * Welcome credits only: the pricing policy version that granted them.
             *
             * @var int|null
             */
            'policy_version' => is_int($this->metadata['policy_version'] ?? null) ? $this->metadata['policy_version'] : null,
        ];
    }
}
