<?php

namespace App\Http\Resources;

use App\Enums\BookingStatus;
use App\Enums\CourierSettlementStatus;
use App\Enums\ParcelStatus;
use App\Models\CourierSettlement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CourierSettlement */
final class CourierSettlementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $status = $this->status;
        $allowed = $this->allowedActions($request);

        return [
            'id' => $this->exists ? (int) $this->id : null,
            'parcel_id' => (int) $this->parcel_id,
            'status' => $status?->value,
            'funding_source' => $this->funding_source?->value,
            'expected_cod_amount' => $this->expected_cod_amount,
            'actual_cod_amount' => $this->actual_cod_amount,
            'effective_cod_amount' => $this->effective_cod_amount,
            'currency' => $this->currency ?: $this->parcel?->booking?->currency,
            'approved_adjustment_id' => $this->approved_adjustment_id ? (int) $this->approved_adjustment_id : null,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'refused_at' => $this->refused_at?->toIso8601String(),
            'reversed_at' => $this->reversed_at?->toIso8601String(),
            'recovered_at' => $this->recovered_at?->toIso8601String(),
            'allowed_actions' => $allowed,
            'events' => $this->whenLoaded('events', fn () => $this->events->map(fn ($event): array => [
                'id' => (int) $event->id,
                'type' => $event->event_type->value,
                'actor_user_id' => $event->actor_user_id ? (int) $event->actor_user_id : null,
                'reason' => $event->reason,
                'has_evidence' => $event->private_file_id !== null,
                'occurred_at' => $event->occurred_at?->toIso8601String(),
            ])->values()),
        ];
    }

    /** @return list<string> */
    private function allowedActions(Request $request): array
    {
        $status = $this->status;
        $isOwner = $request->user()?->storeOwnerProfile?->id === $this->parcel?->booking?->store?->store_owner_profile_id;
        $allowed = [];
        /** @var list<string> $allowed */
        $isActivePendingCod = $this->parcel?->booking?->status === BookingStatus::Active
            && $this->parcel?->status === ParcelStatus::Pending
            && $this->parcel?->is_cod;
        if ($isOwner && $isActivePendingCod) {
            if (! $this->exists) {
                $allowed = ['payment', 'refusal'];
            } elseif ($status === CourierSettlementStatus::Paid) {
                $allowed = ['refusal'];
            }
        }
        if ($isOwner && $status === CourierSettlementStatus::Refused && $this->paid_at) {
            $allowed = ['reversal'];
        }
        if ($isOwner && $status === CourierSettlementStatus::Reversed) {
            $allowed = ['recovery'];
        }

        return $allowed;
    }
}
