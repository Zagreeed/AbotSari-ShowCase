<?php

use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Store;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('counts only active bookings parcels as arriving on the owner dashboard', function () {
    $store = Store::factory()->create();
    foreach ([BookingStatus::Pending, BookingStatus::PaymentRequired, BookingStatus::Declined, BookingStatus::Cancelled, BookingStatus::Active] as $status) {
        Booking::factory()->create(['store_id' => $store->id, 'status' => $status])->parcels()->create([
            'position' => 1, 'size_category' => 'small', 'content_category' => 'other',
            'allocated_fee' => '25.00', 'is_base_fee' => true, 'status' => ParcelStatus::Pending,
        ]);
    }

    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/dashboard/summary')
        ->assertOk()->assertJsonPath('data.pending_parcels', 1);
});

it('reads earnings from and to as Philippine calendar dates', function () {
    $store = Store::factory()->create();
    $complete = function (string $completedAtUtc, string $fee) use ($store): void {
        $booking = Booking::factory()->create([
            'store_id' => $store->id, 'status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed,
            'service_fee' => $fee, 'completed_at' => CarbonImmutable::parse($completedAtUtc, 'UTC'),
        ]);
        $booking->paymentReferences()->create([
            'purpose' => 'service_fee', 'submitted_by_user_id' => $store->owner->user_id,
            'verified_by_user_id' => $store->owner->user_id, 'payment_method' => 'cash',
            'amount' => $fee, 'currency' => 'PHP', 'status' => 'confirmed',
            'submitted_at' => now(), 'verified_at' => now(),
        ]);
    };
    // Monday 2026-09-28 01:00 PHT is Sunday 17:00 UTC: inside the week.
    $complete('2026-09-27 17:00:00', '40.00');
    // Sunday 2026-09-27 23:30 PHT is 15:30 UTC: the week before.
    $complete('2026-09-27 15:30:00', '7.00');
    // Wednesday 2026-09-30 23:30 PHT is 15:30 UTC: the last day still counts.
    $complete('2026-09-30 15:30:00', '5.00');
    // Thursday 2026-10-01 00:30 PHT is Wednesday 16:30 UTC: after `to`.
    $complete('2026-09-30 16:30:00', '3.00');

    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/earnings?from=2026-09-28&to=2026-09-30')
        ->assertOk()->assertJsonPath('data.total', '45.00')->assertJsonPath('data.completed_bookings', 2);
});
