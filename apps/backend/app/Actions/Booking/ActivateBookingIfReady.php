<?php

namespace App\Actions\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\StoreSetting;
use App\Services\Payment\PaymentObligationSatisfaction;
use Carbon\CarbonImmutable;

final class ActivateBookingIfReady
{
    public function __construct(
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(Booking $booking): Booking
    {
        $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
        if ($locked->status === BookingStatus::Active) {
            return $locked;
        }
        if ($locked->status !== BookingStatus::PaymentRequired || $locked->accepted_at === null) {
            throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Booking is not awaiting activation.', 409);
        }

        $parcels = $locked->parcels()->lockForUpdate()->get();
        $settings = StoreSetting::query()->where('store_id', $locked->store_id)->lockForUpdate()->firstOrFail();
        $obligations = $this->satisfaction->activationObligations($locked, true);
        $hasAdjustmentGate = $locked->paymentAdjustments()->lockForUpdate()->whereNotIn('status', ['resolved', 'cancelled'])->exists();
        $hasDisputeGate = $locked->paymentDisputes()->lockForUpdate()->where('status', '!=', 'resolved')->where('affected_transition', 'activation')->exists();

        if (! $this->satisfaction->allSatisfied($obligations) || $hasAdjustmentGate || $hasDisputeGate) {
            return $locked;
        }
        if ($settings->reserved_parcel_count < $parcels->count()) {
            throw new BusinessRuleException('BOOKING_RESERVATION_INVALID', 'The booking capacity reservation is unavailable.', 409);
        }

        $now = now();
        foreach ($parcels as $parcel) {
            $expiresAt = match ($locked->booking_type->value) {
                'walk_in' => $now->copy()->addHours((int) config('booking.walk_in_reservation_hours')),
                'on_demand' => $now->copy()->addHours((int) config('booking.on_demand_reservation_hours')),
                // The hold runs to the end of the window's last Philippine day, plus the grace period.
                'pre_scheduled' => $parcel->expected_until === null ? null : CarbonImmutable::parse($parcel->expected_until->toDateString(), 'Asia/Manila')
                    ->endOfDay()->addHours((int) config('booking.pre_scheduled_reservation_hours'))->utc(),
            };
            if ($expiresAt === null) {
                throw new BusinessRuleException('BOOKING_SCHEDULE_REQUIRED', 'A scheduled parcel requires a delivery date before activation.', 409);
            }
            $parcel->update(['reservation_expires_at' => $expiresAt]);
        }

        $locked->update([
            'status' => BookingStatus::Active,
            'payment_status' => PaymentStatus::Confirmed,
            'activated_at' => $now,
            'payment_review_paused_at' => null,
            'payment_review_reference_id' => null,
        ]);
        $this->activity->handle(
            $locked,
            null,
            'booking.activated',
            BookingStatus::PaymentRequired->value,
            BookingStatus::Active->value,
        );

        return $locked;
    }
}
