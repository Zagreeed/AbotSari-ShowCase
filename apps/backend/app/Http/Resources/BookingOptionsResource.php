<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingOptionsResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'terms_version' => (string) config('booking.terms_version'),
            'terms_text' => (string) config('booking.terms_text'),
            'currency' => 'PHP',
            'timezone' => 'Asia/Manila',
            'walk_in_reservation_hours' => (int) config('booking.walk_in_reservation_hours'),
            'pre_scheduled_reservation_hours' => (int) config('booking.pre_scheduled_reservation_hours'),
            'maximum_parcels' => 5,
            'scheduled_horizon_days' => (int) config('booking.scheduled_horizon_days'),
            'on_demand_response_minutes' => (int) config('booking.on_demand_response_minutes'),
            'booking_qr_ttl_hours' => (int) config('booking.booking_qr_ttl_hours'),
            'payment_due_minutes' => (int) config('booking.payment_due_minutes'),
            'payment_correction_minutes' => (int) config('booking.payment_correction_minutes'),
            'on_demand_reservation_hours' => (int) config('booking.on_demand_reservation_hours'),
            'deferred_cod_eligible' => ! $this->resource->hasUnresolvedDeferredCodDefault(),
        ];
    }

    public function withResponse(Request $request, $response): void
    {
        $response->headers->set('Cache-Control', 'private, no-store');
    }
}
