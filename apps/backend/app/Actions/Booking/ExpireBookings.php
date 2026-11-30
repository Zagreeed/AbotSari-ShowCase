<?php

namespace App\Actions\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ParcelStatus;
use App\Enums\PaymentDueStage;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\StoreSetting;
use App\Services\Booking\BookingCredentialService;
use App\Services\Booking\CancelPaymentRequiredBooking;
use App\Services\Payment\PaymentObligationSatisfaction;
use Illuminate\Support\Facades\DB;

final class ExpireBookings
{
    public function __construct(
        private readonly RecordBookingActivity $activity,
        private readonly BookingCredentialService $credentials,
        private readonly CancelPaymentRequiredBooking $cancelAccepted,
        private readonly PaymentObligationSatisfaction $satisfaction,
    ) {}

    public function handleDue(): int
    {
        $count = 0;
        $pendingIds = Booking::query()->where('status', BookingStatus::Pending)
            ->where(function ($query): void {
                $query->where(fn ($onDemand) => $onDemand->where('booking_type', BookingType::OnDemand)->where('response_deadline_at', '<=', now()))
                    ->orWhere(fn ($walkIn) => $walkIn->where('booking_type', BookingType::WalkIn)->whereHas('bookingCredentials', fn ($credentials) => $credentials->where('status', 'active')->where('expires_at', '<=', now())));
            })->orderBy('id')->pluck('id');
        foreach ($pendingIds as $id) {
            $count += DB::transaction(fn (): int => $this->expirePending((int) $id));
        }

        $paymentIds = Booking::query()->where('status', BookingStatus::PaymentRequired)
            ->where(fn ($query) => $query->where('payment_due_at', '<=', now())->orWhere('payment_correction_due_at', '<=', now()))
            ->orderBy('id')->pluck('id');
        foreach ($paymentIds as $id) {
            $count += DB::transaction(fn (): int => $this->expirePayment((int) $id));
        }

        $parcelIds = Parcel::query()->where('status', ParcelStatus::Pending)
            ->whereNotNull('reservation_expires_at')->where('reservation_expires_at', '<=', now())
            ->whereHas('booking', fn ($bookings) => $bookings->where('status', BookingStatus::Active))
            ->orderBy('id')->pluck('id');
        foreach ($parcelIds as $id) {
            $count += DB::transaction(fn (): int => $this->expireActiveParcel((int) $id));
        }

        return $count;
    }

    private function expirePending(int $bookingId): int
    {
        $booking = Booking::query()->lockForUpdate()->find($bookingId);
        if (! $booking || $booking->status !== BookingStatus::Pending) {
            return 0;
        }
        $due = ($booking->booking_type === BookingType::OnDemand && $booking->response_deadline_at?->isPast())
            || ($booking->booking_type === BookingType::WalkIn && $booking->bookingCredentials()->where('status', 'active')->where('expires_at', '<=', now())->lockForUpdate()->exists());
        if (! $due) {
            return 0;
        }
        $now = now();
        $booking->parcels()->where('status', ParcelStatus::Pending)->update(['status' => ParcelStatus::Expired, 'expired_at' => $now]);
        $this->credentials->invalidate($booking, 'request_expired');
        $booking->update(['status' => BookingStatus::Expired, 'expired_at' => $now]);
        // A walk-in that was never scanned at the counter is the shopper's business only.
        $this->activity->handle($booking, null, 'booking.expired', 'pending', 'expired', ['reason' => 'response_expired'], array_values(array_filter([
            ['user' => $booking->shopper->user, 'title' => 'Booking expired', 'message' => $booking->booking_type === BookingType::OnDemand
                ? "The store did not respond in time, so booking #{$booking->id} expired. Choose another store or create a new request."
                : "Booking #{$booking->id} expired. Create a new booking when you are ready."],
            $booking->booking_type === BookingType::OnDemand
                ? ['user' => $booking->store->owner->user, 'title' => 'Request expired', 'message' => "On-Demand request #{$booking->id} expired without a response."]
                : null,
        ])));

        return 1;
    }

    private function expirePayment(int $bookingId): int
    {
        $booking = Booking::query()->lockForUpdate()->find($bookingId);
        if (! $booking || $booking->status !== BookingStatus::PaymentRequired) {
            return 0;
        }
        $obligations = $this->satisfaction->activationObligations($booking, true);
        if ($this->satisfaction->allSatisfied($obligations)) {
            return 0;
        }
        $pausing = $this->satisfaction->reviewPausingReference($booking, $obligations);
        $correctionExpired = $booking->payment_correction_due_at?->isPast() === true;

        if ($pausing) {
            $booking->update([
                // A pause first noticed here starts now: backdating it to the receipt would count
                // time the clock was rightly running (e.g. while cash was still owed) as paused.
                'payment_review_paused_at' => $booking->payment_review_paused_at ?? now(),
                'payment_review_reference_id' => $pausing->id,
            ]);

            return 0;
        }
        if ($booking->payment_correction_due_at?->isFuture() === true || (! $correctionExpired && $booking->payment_due_at?->isFuture())) {
            return 0;
        }

        $this->cancelAccepted->handle($booking, null, 'payment_expired', 'booking.payment_expired');

        return 1;
    }

    private function expireActiveParcel(int $parcelId): int
    {
        $bookingId = Parcel::query()->whereKey($parcelId)->value('booking_id');
        if ($bookingId === null) {
            return 0;
        }
        $booking = Booking::query()->lockForUpdate()->findOrFail($bookingId);
        $parcel = Parcel::query()->lockForUpdate()->find($parcelId);
        if (! $parcel || $booking->status !== BookingStatus::Active || $parcel->status !== ParcelStatus::Pending || ! $parcel->reservation_expires_at?->isPast()) {
            return 0;
        }
        $settings = StoreSetting::query()->where('store_id', $booking->store_id)->lockForUpdate()->firstOrFail();
        if ($settings->reserved_parcel_count > 0) {
            $settings->decrement('reserved_parcel_count');
        }
        $now = now();
        $parcel->update(['status' => ParcelStatus::Expired, 'expired_at' => $now]);
        $this->activity->handle($booking, null, 'parcel.expired', 'pending', 'expired', ['parcel_id' => $parcel->id], [
            ['user' => $booking->shopper->user, 'title' => 'Parcel expired', 'message' => 'A parcel reservation expired before receipt.'],
            ['user' => $booking->store->owner->user, 'title' => 'Parcel expired', 'message' => 'A parcel reservation expired before receipt.'],
        ]);
        $this->finishIfTerminal($booking, $now);

        return 1;
    }

    private function finishIfTerminal(Booking $booking, $now): void
    {
        if ($booking->parcels()->whereNotIn('status', [ParcelStatus::Claimed, ParcelStatus::Expired])->exists()) {
            return;
        }
        $claimed = $booking->parcels()->where('status', ParcelStatus::Claimed)->exists();
        if (! $claimed) {
            // Nothing was ever released, so nothing is owed at a claim that will not happen. This
            // matters for a claim-settled booking, whose cash service fee is the one obligation
            // that would otherwise outlive the booking with no way left to settle it.
            $booking->paymentObligations()
                ->where('due_stage', PaymentDueStage::Claim)
                ->whereNull('voided_at')
                ->lockForUpdate()
                ->update(['voided_at' => $now]);
        }
        $booking->update([
            'status' => $claimed ? BookingStatus::Completed : BookingStatus::Expired,
            'completed_at' => $claimed ? $now : null,
            'expired_at' => $claimed ? null : $now,
        ]);
    }
}
