<?php

use App\Actions\Booking\ExpireBookings;
use App\Actions\Notification\SendDueReminders;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ParcelStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Notification;
use App\Models\OutboxEvent;
use App\Models\Parcel;
use App\Models\Rating;
use App\Models\Store;
use App\Models\User;
use App\Services\Booking\CancelPaymentRequiredBooking;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** 23:00 Manila keeps day-level reminders (and their store warnings) out of deadline tests. */
const MANILA_NIGHT = '2026-10-13 15:00:00';

const MANILA_MORNING = '2026-10-13 02:00:00';

function pushTypes(User $user): array
{
    return Notification::query()->where('recipient_user_id', $user->id)->orderBy('id')->pluck('type')->all();
}

function sendReminders(): int
{
    return app(SendDueReminders::class)->handleDue();
}

it('reminds both sides once before an On-Demand response deadline', function () {
    $this->travelTo(MANILA_NIGHT);
    $booking = Booking::factory()->create(['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->addMinutes(2)]);
    Booking::factory()->create(['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->addMinutes(8)]);

    expect(sendReminders())->toBe(2)->and(sendReminders())->toBe(0)
        ->and(pushTypes($booking->shopper->user))->toBe(['booking.response_expiring'])
        ->and(pushTypes($booking->store->owner->user))->toBe(['booking.response_reminder'])
        ->and(Notification::query()->where('type', 'booking.response_reminder')->value('message'))->toBe("On-Demand request #{$booking->id} expires in 2 min. Respond now.")
        ->and(OutboxEvent::query()->where('event_type', 'notification.push')->count())->toBe(2);
});

it('reminds the shopper before the payment deadline and the owner about pending cash', function () {
    $this->travelTo(MANILA_NIGHT);
    $booking = Booking::factory()->create(['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(8)]);
    $booking->paymentReferences()->create([
        'purpose' => PaymentPurpose::BookingPayment, 'submitted_by_user_id' => $booking->shopper->user_id,
        'payment_method' => PaymentMethod::Cash, 'amount' => '125.00', 'currency' => 'PHP', 'status' => PaymentStatus::CashDue, 'submitted_at' => now(),
    ]);
    Booking::factory()->create(['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(8), 'payment_review_paused_at' => now()]);

    expect(sendReminders())->toBe(2)->and(sendReminders())->toBe(0)
        ->and(pushTypes($booking->shopper->user))->toBe(['payment.deadline_reminder'])
        ->and(pushTypes($booking->store->owner->user))->toBe(['payment.cash_pending'])
        ->and(Notification::query()->where('type', 'payment.deadline_reminder')->value('message'))->toBe("Complete payment for booking #{$booking->id} before 11:08 PM.");

    // A rejected payment opens a new, shorter correction window that earns its own reminder.
    $this->travelTo(now()->addMinutes(20));
    $booking->update(['payment_correction_due_at' => now()->addMinutes(4)]);

    expect(sendReminders())->toBe(2)
        ->and(pushTypes($booking->shopper->user))->toBe(['payment.deadline_reminder', 'payment.deadline_reminder']);
});

it('holds day-level reminders for waking hours in Manila', function () {
    $this->travelTo(MANILA_NIGHT);
    $booking = Booking::factory()->create(['status' => BookingStatus::Active]);
    Parcel::factory()->for($booking)->create(['expected_from' => '2026-10-13']);

    expect(sendReminders())->toBe(0);

    $this->travelTo('2026-10-14 01:00:00'); // 09:00 Manila the next day: no longer "expected today".
    Parcel::query()->update(['expected_from' => '2026-10-14']);

    sendReminders();

    expect(pushTypes($booking->shopper->user))->toBe(['booking.delivery_reminder'])
        ->and(pushTypes($booking->store->owner->user))->toContain('parcel.expected_today');
});

it('nudges both sides daily about a parcel waiting more than a day', function () {
    $this->travelTo(MANILA_MORNING);
    $booking = Booking::factory()->create(['status' => BookingStatus::Active]);
    Parcel::factory()->for($booking)->create(['status' => ParcelStatus::Received, 'received_at' => now()->subHours(30)]);
    Parcel::factory()->for(Booking::factory()->create(['status' => BookingStatus::Active]))->create(['status' => ParcelStatus::Received, 'received_at' => now()->subHours(5)]);

    sendReminders();
    sendReminders();

    expect(pushTypes($booking->shopper->user))->toBe(['parcel.pickup_reminder'])
        ->and(Notification::query()->where('recipient_user_id', $booking->shopper->user_id)->value('message'))->toContain('for 1 day')
        ->and(Notification::query()->where('type', 'parcel.pickup_reminder')->count())->toBe(2);

    $this->travelTo(now()->addDay());
    sendReminders();

    expect(pushTypes($booking->shopper->user))->toBe(['parcel.pickup_reminder', 'parcel.pickup_reminder']);
});

it('asks for a rating once, only for recent unrated completions', function () {
    $this->travelTo(MANILA_MORNING);
    $due = Booking::factory()->create(['status' => BookingStatus::Completed, 'completed_at' => now()->subHours(3)]);
    $rated = Booking::factory()->create(['status' => BookingStatus::Completed, 'completed_at' => now()->subHours(3)]);
    Rating::query()->create(['booking_id' => $rated->id, 'shopper_profile_id' => $rated->shopper_profile_id, 'store_id' => $rated->store_id, 'score' => 5]);
    $stale = Booking::factory()->create(['status' => BookingStatus::Completed, 'completed_at' => now()->subDays(8)]);
    $fresh = Booking::factory()->create(['status' => BookingStatus::Completed, 'completed_at' => now()->subHour()]);

    sendReminders();
    sendReminders();

    expect(pushTypes($due->shopper->user))->toBe(['booking.rating_reminder'])
        ->and(pushTypes($rated->shopper->user))->toBe([])
        ->and(pushTypes($stale->shopper->user))->toBe([])
        ->and(pushTypes($fresh->shopper->user))->toBe([]);
});

it('warns an owner once a day about low credits and a nearly full store', function () {
    $this->travelTo(MANILA_MORNING);
    $store = Store::factory()->create();
    $store->settings->update(['max_parcel_capacity' => 20, 'current_parcel_count' => 12, 'reserved_parcel_count' => 6]); // 10 factory credits - 6 reserved = 4 left.
    $owner = $store->owner->user;

    sendReminders();
    sendReminders();

    expect(pushTypes($owner))->toBe(['store.credits_low', 'store.capacity_warning'])
        ->and(Notification::query()->where('type', 'store.capacity_warning')->value('message'))->toBe('Your store is holding 18/20 parcels.');

    $this->travelTo(now()->addDay());
    sendReminders();

    expect(pushTypes($owner))->toHaveCount(4);
});

it('tells only the party who did not act when an accepted booking is cancelled', function () {
    $this->travelTo(MANILA_NIGHT);
    $byShopper = Booking::factory()->create(['status' => BookingStatus::PaymentRequired]);
    app(CancelPaymentRequiredBooking::class)->handle($byShopper, $byShopper->shopper->user, 'changed_mind');

    $expired = Booking::factory()->create(['status' => BookingStatus::PaymentRequired]);
    app(CancelPaymentRequiredBooking::class)->handle($expired, null, 'payment_expired', 'booking.payment_expired');

    expect(pushTypes($byShopper->shopper->user))->toBe([])
        ->and(pushTypes($byShopper->store->owner->user))->toBe(['booking.cancelled'])
        ->and(pushTypes($expired->shopper->user))->toBe(['booking.payment_expired'])
        ->and(pushTypes($expired->store->owner->user))->toBe(['booking.payment_expired'])
        ->and(Notification::query()->where('recipient_user_id', $expired->shopper->user_id)->value('message'))->toBe("Booking #{$expired->id} expired because payment was not completed in time.");
});

it('tells both sides when an On-Demand request expires unanswered', function () {
    $this->travelTo(MANILA_NIGHT);
    $booking = Booking::factory()->create(['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->subMinute()]);

    app(ExpireBookings::class)->handleDue();

    expect($booking->fresh()->status)->toBe(BookingStatus::Expired)
        ->and(pushTypes($booking->shopper->user))->toBe(['booking.expired'])
        ->and(pushTypes($booking->store->owner->user))->toBe(['booking.expired']);
});

it('filters unread notifications and counts them for the recipient only', function () {
    $user = User::factory()->create();
    $other = User::factory()->create();
    foreach ([[$user, null], [$user, now()], [$user, null], [$other, null]] as [$recipient, $readAt]) {
        Notification::query()->create(['recipient_user_id' => $recipient->id, 'type' => 'booking.accepted', 'title' => 'T', 'message' => 'M', 'read_at' => $readAt]);
    }
    $token = bookingActor($user);

    $this->withToken($token)->getJson('/api/v1/notifications/unread-count')->assertOk()->assertExactJson(['data' => ['count' => 2]]);
    $this->withToken($token)->getJson('/api/v1/notifications?unread=1')->assertOk()->assertJsonCount(2, 'data');
    $this->withToken($token)->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(3, 'data');
    $this->withToken($token)->postJson('/api/v1/notifications/read-all')->assertOk();
    $this->withToken($token)->getJson('/api/v1/notifications/unread-count')->assertExactJson(['data' => ['count' => 0]]);
});
