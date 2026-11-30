<?php

namespace App\Http\Resources;

use App\Models\Parcel;
use App\Services\Booking\BookingEarnings;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

class TransactionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'booking_type' => $this->booking_type->value,
            'status' => $this->status->value,
            'service_fee' => $this->service_fee,
            'currency' => $this->currency,
            'payment' => ['method' => $this->payment_method->value, 'status' => $this->payment_status->value],
            'parcels' => ParcelResource::collection($this->whenLoaded('parcels')),
            'parcel_summary' => $this->whenLoaded('parcels', fn (): array => $this->parcelSummary($this->parcels)),
            'fee_breakdown' => $this->whenLoaded('parcels', fn (): array => $this->feeBreakdown($this->parcels)),
            'store' => $this->whenLoaded('store', fn (): array => ['id' => (int) $this->store->id, 'name' => $this->store->name]),
            /** Owner viewers only: first name and last initial. */
            'shopper' => $this->when($request->user()?->storeOwnerProfile !== null && $this->relationLoaded('shopper'), fn (): array => BookingResource::shopperName($this->shopper)),
            /** Completed, paid bookings, owner viewers only: service fee plus the COD conversion fees the store kept. */
            'earned' => $this->when(BookingEarnings::applies($this->resource) && $request->user()?->storeOwnerProfile !== null && $this->relationLoaded('parcels'), fn (): array => BookingEarnings::for($this->resource)),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'terminal_at' => ($this->completed_at ?? $this->cancelled_at ?? $this->declined_at ?? $this->expired_at)?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /**
     * @param  Collection<int, Parcel>  $parcels
     * @return array{total: int, received: int, claimed: int, expired: int}
     */
    private function parcelSummary(Collection $parcels): array
    {
        return [
            'total' => (int) $parcels->count(),
            'received' => (int) $parcels->where('status.value', 'received')->count(),
            'claimed' => (int) $parcels->where('status.value', 'claimed')->count(),
            'expired' => (int) $parcels->where('status.value', 'expired')->count(),
        ];
    }

    /**
     * @param  Collection<int, Parcel>  $parcels
     * @return array{combined_service_fee: string, line_items: list<array{parcel_id: int, allocated_fee: string, is_base_fee: bool}>}
     */
    private function feeBreakdown(Collection $parcels): array
    {
        return [
            'combined_service_fee' => (string) $this->service_fee,
            'line_items' => $parcels->map(fn (Parcel $parcel): array => [
                'parcel_id' => (int) $parcel->id,
                'allocated_fee' => (string) $parcel->allocated_fee,
                'is_base_fee' => (bool) $parcel->is_base_fee,
            ])->values(),
        ];
    }
}
