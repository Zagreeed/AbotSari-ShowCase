<?php

namespace App\Http\Resources;

use App\Enums\CreditPurchaseStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CreditPurchaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $payment = $this->relationLoaded('paymentReferences') ? $this->paymentReferences->first() : null;

        return [
            'id' => (int) $this->id,
            'plan_code' => $this->plan_code,
            'plan_name' => $this->plan_name,
            'parcel_credits' => (int) $this->parcel_credits,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'status' => $this->status->value,
            /** The PayMongo page to pay on; only while the purchase is waiting, and only for its store owner (never in the admin list). */
            'checkout_url' => $this->status === CreditPurchaseStatus::Pending && $request->user()?->storeOwnerProfile ? $this->checkout_url : null,
            'store' => $this->whenLoaded('store', fn (): array => ['id' => (int) $this->store->id, 'name' => $this->store->name]),
            'payment' => $payment ? new PaymentReferenceResource($payment) : null,
            'created_at' => $this->created_at?->toIso8601String(),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            'rejected_at' => $this->failed_at?->toIso8601String(),
            'rejection_reason' => $this->failure_reason,
        ];
    }
}
