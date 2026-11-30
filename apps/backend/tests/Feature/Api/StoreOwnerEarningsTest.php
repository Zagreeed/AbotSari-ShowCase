<?php

use App\Enums\BookingStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Store;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** A completed booking whose service fee the store confirmed, so it counts as earnings. */
function earnedBooking(Store $store, string $fee, string $completedAt, PaymentMethod $method = PaymentMethod::Cash, ?string $premium = null): Booking
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $booking = Booking::factory()->create([
        'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id,
        'status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed,
        'payment_method' => $method, 'service_fee' => $fee, 'completed_at' => CarbonImmutable::parse($completedAt, 'Asia/Manila')->utc(),
    ]);
    $parcel = $booking->parcels()->create(['position' => 1, 'size_category' => 'small', 'content_category' => 'other', 'allocated_fee' => $fee, 'is_base_fee' => true, 'status' => ParcelStatus::Claimed, 'claimed_at' => now()]);
    $booking->paymentReferences()->create([
        'purpose' => 'service_fee', 'submitted_by_user_id' => $shopper->id, 'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => $method->value, 'amount' => $fee, 'currency' => 'PHP', 'status' => 'confirmed',
        'submitted_at' => now(), 'verified_at' => now(),
    ]);
    if ($premium !== null) {
        DeferredCodRecord::create([
            'parcel_id' => $parcel->id, 'cod_amount' => '800.00', 'max_coverage' => '800.00', 'premium_fee' => $premium,
            'status' => DeferredCodStatus::Reimbursed, 'requested_at' => now(), 'accepted_at' => now(), 'paid_by_store_at' => now(), 'reimbursed_at' => now(),
        ]);
    }

    return $booking;
}

it('serves the window by Philippine day, by how shoppers paid, and the premiums beside the total', function () {
    $store = Store::factory()->create();
    earnedBooking($store, '75.00', '2026-09-14 09:00', PaymentMethod::Gcash);
    // 11:30 PM on the 16th in Manila is still the 16th, although it is the 16th 15:30 UTC.
    earnedBooking($store, '25.00', '2026-09-16 23:30', PaymentMethod::Maya, premium: '24.00');
    earnedBooking($store, '50.00', '2026-09-16 10:00');
    // A premium the shopper has not repaid (defaulted) is not reported.
    $defaulted = earnedBooking($store, '0.00', '2026-09-17 10:00', premium: '30.00');
    $defaulted->parcels()->first()->deferredCodRecord->update(['status' => DeferredCodStatus::Defaulted]);
    earnedBooking($store, '40.00', '2026-09-21 08:00'); // outside the window

    $response = $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/earnings?from=2026-09-14&to=2026-09-20')->assertOk();

    $response->assertJsonPath('data.total', '150.00')
        ->assertJsonPath('data.completed_bookings', 4)
        ->assertJsonCount(7, 'data.days')
        ->assertJsonPath('data.days.0', ['date' => '2026-09-14', 'total' => '75.00'])
        ->assertJsonPath('data.days.1', ['date' => '2026-09-15', 'total' => '0.00'])
        ->assertJsonPath('data.days.2', ['date' => '2026-09-16', 'total' => '75.00'])
        ->assertJsonPath('data.days.6', ['date' => '2026-09-20', 'total' => '0.00'])
        ->assertJsonPath('data.deferred_cod_premium_total', '24.00')
        ->assertJsonPath('data.deferred_cod_premium_bookings', 1);
    expect(collect($response->json('data.by_method'))->pluck('total', 'method')->all())
        ->toBe(['cash' => '50.00', 'gcash' => '75.00', 'maya' => '25.00']);
});

it('serves zeros for an empty window and leaves out the days without a full range', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->getJson('/api/v1/store-owner/earnings?from=2026-09-14&to=2026-09-15')->assertOk()
        ->assertJsonPath('data.total', '0.00')
        ->assertJsonPath('data.days', [['date' => '2026-09-14', 'total' => '0.00'], ['date' => '2026-09-15', 'total' => '0.00']])
        ->assertJsonPath('data.deferred_cod_premium_total', '0.00')
        ->assertJsonPath('data.deferred_cod_premium_bookings', 0);
    $this->withToken($token)->getJson('/api/v1/store-owner/earnings')->assertOk()->assertJsonPath('data.days', []);
});

it('lists in the ledger the bookings that ended in the earnings window, counting only paid ones', function () {
    $store = Store::factory()->create();
    // Requested well before the window, completed inside it: the ledger follows completion.
    $inside = earnedBooking($store, '40.00', '2026-09-16 23:30');
    $inside->forceFill(['created_at' => CarbonImmutable::parse('2026-09-01')])->save();
    $outside = earnedBooking($store, '25.00', '2026-09-21 01:00');
    $outside->forceFill(['created_at' => CarbonImmutable::parse('2026-09-15')])->save();

    // Completed in the window, but its fee is not confirmed: listed without `earned`, never in the total.
    $unpaid = earnedBooking($store, '30.00', '2026-09-15 10:00');
    $unpaid->forceFill(['payment_status' => PaymentStatus::Pending])->save();
    // Cancelled in the window: listed by when it ended, outside the completed filter.
    Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Cancelled, 'cancelled_at' => CarbonImmutable::parse('2026-09-17 09:00', 'Asia/Manila')->utc(), 'created_at' => CarbonImmutable::parse('2026-08-01')]);
    $token = bookingActor($store->owner->user);

    $ledger = $this->withToken($token)->getJson('/api/v1/store-owner/transactions?status=completed&from=2026-09-14&to=2026-09-20&page=1')->assertOk();
    expect(collect($ledger->json('data'))->pluck('id')->all())->toBe([$inside->id, $unpaid->id])
        ->and($ledger->json('data.0.earned.total'))->toBe('40.00')
        ->and($ledger->json('data.1'))->not->toHaveKey('earned');
    $this->withToken($token)->getJson('/api/v1/store-owner/earnings?from=2026-09-14&to=2026-09-20')
        ->assertOk()->assertJsonPath('data.total', '40.00');
    $this->withToken($token)->getJson('/api/v1/store-owner/transactions?from=2026-09-14&to=2026-09-20')
        ->assertOk()->assertJsonCount(3, 'data');
    $this->withToken($token)->getJson('/api/v1/store-owner/transactions?page=0')->assertUnprocessable()->assertJsonValidationErrors('page');
});

it('validates the window', function (string $query, string $field) {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))->getJson("/api/v1/store-owner/earnings?{$query}")
        ->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    'to before from' => ['from=2026-09-20&to=2026-09-14', 'to'],
    'over 366 days' => ['from=2025-01-01&to=2026-09-14', 'to'],
    'not a date' => ['from=14-09-2026', 'from'],
]);

it('counts only the owner\'s own store, and refuses a shopper', function () {
    $mine = Store::factory()->create();
    $theirs = Store::factory()->create();
    earnedBooking($mine, '25.00', '2026-09-16 10:00');
    earnedBooking($theirs, '75.00', '2026-09-16 10:00');

    $this->withToken(bookingActor($mine->owner->user))->getJson('/api/v1/store-owner/earnings?from=2026-09-14&to=2026-09-20')
        ->assertOk()->assertJsonPath('data.total', '25.00');
    $this->withToken(bookingActor(User::factory()->shopper()->create()))->getJson('/api/v1/store-owner/earnings')
        ->assertForbidden();
});
