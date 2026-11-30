<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminTransactionResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     booking_id: int|null,
     *     credit_purchase_id: int|null,
     *     store: array{id: int, name: string}|null,
     *     purpose: string,
     *     payment_method: string,
     *     amount: string,
     *     currency: string,
     *     status: string,
     *     external_reference_hint: string|null,
     *     submitted_at: string|null,
     *     verified_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_id' => $this->booking_id ? (int) $this->booking_id : null,
            'credit_purchase_id' => $this->store_credit_purchase_id ? (int) $this->store_credit_purchase_id : null,
            'store' => $this->store(),
            'purpose' => $this->purpose->value,
            'payment_method' => $this->payment_method->value,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'status' => $this->status->value,
            'external_reference_hint' => $this->externalReferenceHint(),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'verified_at' => $this->verified_at?->toIso8601String(),
        ];
    }

    private function externalReferenceHint(): ?string
    {
        $reference = $this->external_reference;
        if ($reference === null || $reference === '') {
            return null;
        }

        return strlen($reference) <= 4
            ? str_repeat('*', strlen($reference))
            : '***'.substr($reference, -4);
    }

    /** @return array{id: int, name: string}|null the store the payment was for: its booking's, its credit purchase's, or its Deferred COD booking's */
    private function store(): ?array
    {
        $store = ($this->relationLoaded('booking') ? $this->booking?->store : null)
            ?? ($this->relationLoaded('creditPurchase') ? $this->creditPurchase?->store : null)
            ?? ($this->relationLoaded('deferredCodRecord') ? $this->deferredCodRecord?->parcel?->booking?->store : null);

        return $store ? ['id' => (int) $store->id, 'name' => $store->name] : null;
    }
}
