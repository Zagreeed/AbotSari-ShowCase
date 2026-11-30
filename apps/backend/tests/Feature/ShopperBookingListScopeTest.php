<?php

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function scopedShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

function scopedBooking(User $shopper, BookingStatus $status, string $createdAt): Booking
{
    return Booking::factory()->for($shopper->shopperProfile, 'shopper')->for(Store::factory())->create([
        'status' => $status,
        'created_at' => $createdAt,
    ]);
}

it('splits a shopper booking list into current and history scopes', function () {
    $shopper = scopedShopper();
    $pending = scopedBooking($shopper, BookingStatus::Pending, '2026-09-01 08:00:00');
    $paying = scopedBooking($shopper, BookingStatus::PaymentRequired, '2026-09-02 08:00:00');
    $active = scopedBooking($shopper, BookingStatus::Active, '2026-09-03 08:00:00');
    $completed = scopedBooking($shopper, BookingStatus::Completed, '2026-09-04 08:00:00');
    $cancelled = scopedBooking($shopper, BookingStatus::Cancelled, '2026-09-05 08:00:00');
    $declined = scopedBooking($shopper, BookingStatus::Declined, '2026-09-06 08:00:00');
    $expired = scopedBooking($shopper, BookingStatus::Expired, '2026-09-07 08:00:00');
    // Another shopper's open booking must never leak into either scope.
    scopedBooking(scopedShopper(), BookingStatus::Pending, '2026-09-08 08:00:00');

    $this->withToken(bookingActor($shopper));

    $this->getJson('/api/v1/bookings?scope=current')->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('data.*.id', [$active->id, $paying->id, $pending->id]);

    $this->getJson('/api/v1/bookings?scope=history')->assertOk()
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('data.*.id', [$expired->id, $declined->id, $cancelled->id, $completed->id]);

    $this->getJson('/api/v1/bookings?scope=history&status=cancelled')->assertOk()
        ->assertJsonPath('data.*.id', [$cancelled->id]);

    $this->getJson('/api/v1/bookings?scope=history&sort=oldest')->assertOk()
        ->assertJsonPath('data.*.id', [$completed->id, $cancelled->id, $declined->id, $expired->id]);

    $this->getJson('/api/v1/bookings?scope=history&from=2026-09-06')->assertOk()
        ->assertJsonPath('data.*.id', [$expired->id, $declined->id]);

    $this->getJson('/api/v1/bookings')->assertOk()->assertJsonPath('meta.total', 7);
});

it('applies the same scopes to a store owner booking list', function () {
    $shopper = scopedShopper();
    $store = Store::factory()->create();
    $open = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create(['status' => BookingStatus::Pending]);
    $done = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create(['status' => BookingStatus::Completed]);

    $this->withToken(bookingActor($store->owner->user));
    $this->getJson('/api/v1/store-owner/bookings?scope=current')->assertOk()->assertJsonPath('data.*.id', [$open->id]);
    $this->getJson('/api/v1/store-owner/bookings?scope=history')->assertOk()->assertJsonPath('data.*.id', [$done->id]);
});

it('rejects an unknown scope or sort', function (string $query) {
    $this->withToken(bookingActor(scopedShopper()))
        ->getJson("/api/v1/bookings?{$query}")
        ->assertUnprocessable();
})->with(['scope=archived', 'sort=cheapest']);
