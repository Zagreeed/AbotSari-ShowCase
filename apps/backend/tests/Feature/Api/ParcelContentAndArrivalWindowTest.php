<?php

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function windowShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

/** @param array<string, mixed> $parcel */
function windowPayload(Store $store, array $parcel): array
{
    $payload = bookingPayload($store);
    $payload['parcels'][0] = [...$payload['parcels'][0], ...$parcel];

    return $payload;
}

it('requires a known content category and returns it on the parcel', function () {
    $store = Store::factory()->create();
    $token = bookingActor(windowShopper());

    $missing = bookingPayload($store);
    unset($missing['parcels'][0]['content_category']);
    $this->withToken($token)->withHeader('Idempotency-Key', 'category-missing')->postJson('/api/v1/bookings', $missing)
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.content_category');
    $this->withHeader('Idempotency-Key', 'category-unknown')->postJson('/api/v1/bookings', windowPayload($store, ['content_category' => 'weapons']))
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.content_category');

    $id = $this->withHeader('Idempotency-Key', 'category-ok')->postJson('/api/v1/bookings', windowPayload($store, ['content_category' => 'electronics_gadgets']))
        ->assertCreated()->json('data.id');

    $this->getJson("/api/v1/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.parcels.0.content_category', 'electronics_gadgets');
});

it('lets a quote omit the content category', function () {
    $store = Store::factory()->create();
    $payload = bookingPayload($store);
    unset($payload['parcels'][0]['content_category']);

    $this->withToken(bookingActor(windowShopper()))->postJson("/api/v1/stores/{$store->id}/booking-quote", $payload)->assertOk();
});

it('bounds the expected arrival window', function (array $window, ?string $error) {
    $store = Store::factory()->create();
    $today = CarbonImmutable::now('Asia/Manila');
    $dates = array_map(fn (?int $days): ?string => $days === null ? null : $today->addDays($days)->toDateString(), $window);
    $response = $this->withToken(bookingActor(windowShopper()))->withHeader('Idempotency-Key', 'window-'.implode('-', $window))
        ->postJson('/api/v1/bookings', windowPayload($store, ['expected_from' => $dates[0], 'expected_until' => $dates[1]]));

    $error === null ? $response->assertCreated() : $response->assertUnprocessable()->assertJsonValidationErrors($error);
})->with([
    'a single day' => [[1, 1], null],
    'fourteen days' => [[2, 16], null],
    'starting today' => [[0, 3], null],
    'fifteen days' => [[2, 17], 'parcels.0.expected_until'],
    'ending before it starts' => [[5, 3], 'parcels.0.expected_until'],
    'starting in the past' => [[-1, 3], 'parcels.0.expected_from'],
    'ending past the horizon' => [[25, 31], 'parcels.0.expected_until'],
    'missing the end' => [[1, null], 'parcels.0.expected_until'],
]);

it('stores the window and holds the parcel until a day after its last date', function () {
    $this->travelTo(CarbonImmutable::parse('2026-06-01 10:00', 'Asia/Manila'));
    $store = Store::factory()->create();
    $shopper = windowShopper();
    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'window-create')
        ->postJson('/api/v1/bookings', windowPayload($store, ['expected_from' => '2026-06-10', 'expected_until' => '2026-06-17']))
        ->assertCreated()
        ->assertJsonPath('data.parcels.0.expected_from', '2026-06-10')
        ->assertJsonPath('data.parcels.0.expected_until', '2026-06-17')
        ->json('data.id');

    $owner = bookingActor($store->owner->user);
    $this->withToken($owner)->withHeader('Idempotency-Key', 'window-accept')
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertOk();
    payOnline($shopper, $store->owner->user, $id, 'window-pay');

    $booking = Booking::findOrFail($id);
    expect($booking->status)->toBe(BookingStatus::Active)
        ->and($booking->parcels()->firstOrFail()->reservation_expires_at->toIso8601String())
        ->toBe(CarbonImmutable::parse('2026-06-18 23:59:59', 'Asia/Manila')->utc()->toIso8601String());
});
