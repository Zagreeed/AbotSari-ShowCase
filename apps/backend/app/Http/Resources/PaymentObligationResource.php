<?php

namespace App\Http\Resources;

use App\Models\PaymentObligation;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentObligation */ final class PaymentObligationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $allocated = $this->whenLoaded('allocations', fn () => $this->allocations->sum(fn ($a): int => Money::toCents((string) $a->amount)), 0);
        $amount = Money::toCents((string) $this->amount);

        return ['id' => (int) $this->id, 'parcel_id' => $this->parcel_id ? (int) $this->parcel_id : null, 'payment_adjustment_id' => $this->payment_adjustment_id ? (int) $this->payment_adjustment_id : null, 'courier_settlement_id' => $this->courier_settlement_id ? (int) $this->courier_settlement_id : null, 'type' => $this->obligation_type->value, 'direction' => $this->direction->value, 'due_stage' => $this->due_stage->value, 'payment_method' => $this->payment_method?->value, 'amount' => $this->amount, 'currency' => $this->currency, 'allocated_amount' => Money::formatCents($allocated), 'outstanding_amount' => Money::formatCents(max(0, $amount - $allocated)), 'is_satisfied' => $allocated === $amount];
    }
}
