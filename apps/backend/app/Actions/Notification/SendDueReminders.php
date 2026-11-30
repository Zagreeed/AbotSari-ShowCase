<?php

namespace App\Actions\Notification;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Enums\StoreListingStatus;
use App\Models\Booking;
use App\Models\Notification;
use App\Models\Store;
use App\Models\User;
use App\Services\StoreCreditBalanceService;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * Time-based reminders from the notification spec. Each one is keyed so a re-run never repeats it;
 * reminders write only an inbox row and a push, never a booking event, to keep timelines clean.
 */
final class SendDueReminders
{
    private const RESPONSE_LEAD_MINUTES = 3;

    private const PAYMENT_LEAD_MINUTES = 10;

    private const CORRECTION_LEAD_MINUTES = 5;

    private const PICKUP_WAIT_HOURS = 24;

    private const RATING_DELAY_HOURS = 2;

    private const RATING_LOOKBACK_DAYS = 7;

    private const CAPACITY_WARNING_RATIO = 0.9;

    /** Day-level reminders wait for waking hours (Manila) instead of buzzing at midnight. */
    private const DAY_STARTS_AT_HOUR = 8;

    private const DAY_ENDS_AT_HOUR = 20;

    private int $sent = 0;

    public function __construct(
        private readonly CreateNotification $notifications,
        private readonly StoreCreditBalanceService $credits,
    ) {}

    public function handleDue(): int
    {
        $this->sent = 0;
        $this->responseDeadlines();
        $this->paymentDeadlines();
        $manila = CarbonImmutable::now('Asia/Manila');
        if ($manila->hour >= self::DAY_STARTS_AT_HOUR && $manila->hour < self::DAY_ENDS_AT_HOUR) {
            $today = $manila->toDateString();
            $this->expectedToday($today);
            $this->unclaimedParcels($today);
            $this->ratings();
            $this->storeWarnings($today);
        }

        return $this->sent;
    }

    private function responseDeadlines(): void
    {
        $this->bookings()->where('status', BookingStatus::Pending)->where('booking_type', BookingType::OnDemand)
            ->whereBetween('response_deadline_at', [now(), now()->addMinutes(self::RESPONSE_LEAD_MINUTES)])
            ->each(function (Booking $booking): void {
                $minutes = $this->minutesLeft($booking->response_deadline_at);
                $this->once($booking->shopper->user, 'booking.response_expiring', "response:{$booking->id}", 'Waiting for the store', "The store has not responded yet. Your request expires in {$minutes} min.", $booking->id);
                $this->once($booking->store->owner->user, 'booking.response_reminder', "response:{$booking->id}", 'Request expiring soon', "On-Demand request #{$booking->id} expires in {$minutes} min. Respond now.", $booking->id);
            });
    }

    private function paymentDeadlines(): void
    {
        // A paused review means the shopper already paid and the clock is stopped on the store.
        $this->bookings()->where('status', BookingStatus::PaymentRequired)->whereNull('payment_review_paused_at')
            ->where(fn ($query) => $query
                ->whereBetween('payment_correction_due_at', [now(), now()->addMinutes(self::CORRECTION_LEAD_MINUTES)])
                ->orWhere(fn ($initial) => $initial->whereNull('payment_correction_due_at')
                    ->whereBetween('payment_due_at', [now(), now()->addMinutes(self::PAYMENT_LEAD_MINUTES)])))
            ->each(function (Booking $booking): void {
                $deadline = $booking->payment_correction_due_at ?? $booking->payment_due_at;
                $key = "payment:{$booking->id}:{$deadline->toIso8601String()}";
                $at = CarbonImmutable::instance($deadline)->setTimezone('Asia/Manila')->format('g:i A');
                $this->once($booking->shopper->user, 'payment.deadline_reminder', $key, 'Payment due soon', "Complete payment for booking #{$booking->id} before {$at}.", $booking->id);
                $cash = $booking->paymentReferences()->where('status', PaymentStatus::CashDue)->value('amount');
                if ($cash !== null) {
                    $this->once($booking->store->owner->user, 'payment.cash_pending', $key, 'Cash payment pending', "Booking #{$booking->id} still requires PHP {$cash} cash confirmation.", $booking->id);
                }
            });
    }

    private function expectedToday(string $today): void
    {
        $this->bookings()->where('status', BookingStatus::Active)
            ->whereHas('parcels', fn ($parcels) => $parcels->where('status', ParcelStatus::Pending)->whereDate('expected_from', $today))
            ->each(function (Booking $booking) use ($today): void {
                $this->once($booking->shopper->user, 'booking.delivery_reminder', "expected:{$booking->id}:{$today}", 'Parcel expected today', "Your parcel is expected at {$booking->store->name} today.", $booking->id);
                $this->once($booking->store->owner->user, 'parcel.expected_today', "expected:{$booking->id}:{$today}", 'Parcel expected today', "A parcel for booking #{$booking->id} is expected today.", $booking->id);
            });
    }

    private function unclaimedParcels(string $today): void
    {
        $this->bookings()->where('status', BookingStatus::Active)
            ->whereHas('parcels', fn ($parcels) => $parcels->where('status', ParcelStatus::Received)->where('received_at', '<=', now()->subHours(self::PICKUP_WAIT_HOURS)))
            ->each(function (Booking $booking) use ($today): void {
                $oldest = $booking->parcels()->where('status', ParcelStatus::Received)->min('received_at');
                $days = max(1, (int) CarbonImmutable::parse($oldest)->diffInDays(now()));
                $waiting = $days === 1 ? '1 day' : "{$days} days";
                $this->once($booking->shopper->user, 'parcel.pickup_reminder', "pickup:{$booking->id}:{$today}", 'Parcel waiting for pickup', "Your parcel has been waiting at {$booking->store->name} for {$waiting}.", $booking->id);
                $this->once($booking->store->owner->user, 'parcel.pickup_reminder', "pickup:{$booking->id}:{$today}", 'Unclaimed parcel', "A parcel for booking #{$booking->id} has been waiting for {$waiting}.", $booking->id);
            });
    }

    private function ratings(): void
    {
        $this->bookings()->where('status', BookingStatus::Completed)->whereDoesntHave('rating')
            ->whereBetween('completed_at', [now()->subDays(self::RATING_LOOKBACK_DAYS), now()->subHours(self::RATING_DELAY_HOURS)])
            ->each(fn (Booking $booking) => $this->once($booking->shopper->user, 'booking.rating_reminder', "rating:{$booking->id}", 'Rate your pickup', "How was your experience with {$booking->store->name}?", $booking->id));
    }

    private function storeWarnings(string $today): void
    {
        Store::query()->where('listing_status', StoreListingStatus::Active)->with(['owner.user', 'settings'])
            ->each(function (Store $store) use ($today): void {
                $available = $this->credits->for($store)['available_credits'];
                if ($available <= StoreCreditBalanceService::LOW_AVAILABLE) {
                    $this->once($store->owner->user, 'store.credits_low', "credits:{$store->id}:{$today}", 'Parcel credits running low', "Only {$available} parcel credits are available after reservations.");
                }
                $settings = $store->settings;
                $held = (int) $settings?->current_parcel_count + (int) $settings?->reserved_parcel_count;
                $maximum = (int) $settings?->max_parcel_capacity;
                if ($maximum > 0 && $held / $maximum >= self::CAPACITY_WARNING_RATIO) {
                    $this->once($store->owner->user, 'store.capacity_warning', "capacity:{$store->id}:{$today}", 'Store almost full', "Your store is holding {$held}/{$maximum} parcels.");
                }
            });
    }

    private function bookings()
    {
        return Booking::query()->with(['shopper.user', 'store.owner.user'])->orderBy('id');
    }

    private function once(User $recipient, string $type, string $key, string $title, string $message, ?int $bookingId = null): void
    {
        DB::transaction(function () use ($recipient, $type, $key, $title, $message, $bookingId): void {
            $sent = Notification::query()->where('recipient_user_id', $recipient->id)->where('type', $type)->where('data->key', $key)->exists();
            if (! $sent) {
                $this->notifications->handle($recipient, $type, $title, $message, ['key' => $key], $bookingId);
                $this->sent++;
            }
        });
    }

    private function minutesLeft(CarbonInterface $deadline): int
    {
        return max(1, (int) ceil(now()->diffInSeconds($deadline) / 60));
    }
}
