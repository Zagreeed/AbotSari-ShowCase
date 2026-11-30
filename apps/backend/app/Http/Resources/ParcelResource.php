<?php

namespace App\Http\Resources;

use App\Models\Parcel;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Parcel */
class ParcelResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'position' => (int) $this->position,
            'courier_name' => $this->courier_name,
            'tracking_number' => $this->tracking_number,
            'description' => $this->description,
            'size_category' => $this->size_category->value,
            /** Null only on parcels booked before categories existed. */
            'content_category' => $this->content_category?->value,
            'is_cod' => (bool) $this->is_cod,
            'cod_amount' => $this->cod_amount,
            'cod_funding_mode' => $this->cod_funding_mode->value,
            'digital_payment_provider' => $this->digital_payment_provider?->value,
            'digital_cod_amount' => $this->digital_cod_amount,
            'cash_cod_amount' => $this->cash_cod_amount,
            'cod_conversion_rate' => $this->cod_conversion_rate,
            'cod_conversion_fee' => $this->cod_conversion_fee,
            'digital_expected_total' => $this->digital_expected_total,
            'cash_expected_total' => $this->cash_expected_total,
            'allocated_fee' => $this->allocated_fee,
            'is_base_fee' => (bool) $this->is_base_fee,
            'status' => $this->status->value,
            /** Pre-Scheduled only: the courier's estimated arrival window as Philippine calendar dates (Y-m-d). */
            'expected_from' => $this->expected_from?->toDateString(),
            'expected_until' => $this->expected_until?->toDateString(),
            'reservation_expires_at' => $this->reservation_expires_at?->toIso8601String(),
            'received_at' => $this->received_at?->toIso8601String(),
            'receipt_photo_available' => $this->receipt_photo_file_id !== null,
            'claimed_at' => $this->claimed_at?->toIso8601String(),
            'expired_at' => $this->expired_at?->toIso8601String(),
            'deferred_cod' => new DeferredCodResource($this->whenLoaded('deferredCodRecord')),
            'courier_settlement' => new CourierSettlementResource($this->whenLoaded('courierSettlement')),
            /** The latest delivery issue the store reported, when loaded (owner booking detail). */
            'latest_issue' => $this->whenLoaded('latestIssue', fn () => $this->latestIssue ? [
                'id' => (int) $this->latestIssue->id,
                'type' => $this->latestIssue->type->value,
                'created_at' => $this->latestIssue->created_at?->toIso8601String(),
            ] : null),
            'booking' => $this->whenLoaded('booking', fn () => [
                'id' => (int) $this->booking->id,
                'status' => $this->booking->status->value,
                'booking_type' => $this->booking->booking_type->value,
                /** Owner viewers only, when the shopper is loaded. */
                'shopper' => $this->when($request->user()?->storeOwnerProfile !== null && $this->booking->relationLoaded('shopper'), fn (): array => BookingResource::shopperName($this->booking->shopper)),
            ]),
        ];
    }
}
