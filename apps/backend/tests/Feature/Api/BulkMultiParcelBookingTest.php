<?php

use App\Actions\Booking\ExpireBookings;
use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('returns an advisory quote that matches authoritative snapshotted creation pricing', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['small_parcel_fee' => 25, 'medium_parcel_fee' => 35]);
    $token = bookingActor($shopper);
    $payload = bulkPayload($store);
    $quotePayload = collect($payload)->only(['booking_type', 'service_fee_payment_method', 'parcels'])->all();

    $quote = $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", $quotePayload)
        ->assertOk()
        ->assertJsonMissingPath('data.covered_parcel_index')
        ->assertJsonPath('data.combined_service_fee', '85.00')
        ->assertJsonPath('data.capacity.required', 3)
        ->assertJsonPath('data.credits.required', 3);
    $reordered = $quotePayload;
    $reordered['parcels'] = array_reverse($reordered['parcels']);
    $this->withToken($token)->postJson("/api/v1/stores/{$store->id}/booking-quote", $reordered)
        ->assertOk()->assertJsonPath('data.combined_service_fee', '85.00');

    $created = $this->withToken($token)->withHeader('Idempotency-Key', 'bulk-quote-parity')->postJson('/api/v1/bookings', $payload)
        ->assertCreated()
        ->assertJsonMissingPath('data.parcel')
        ->assertJsonMissingPath('data.expected_from')
        ->assertJsonMissingPath('data.reservation_expires_at')
        ->assertJsonPath('data.parcel_summary.total', 3)
        ->assertJsonMissingPath('data.fee_breakdown.covered_parcel_index')
        ->assertJsonMissingPath('data.fee_breakdown.line_items.0.fee_component');

    expect($created->json('data.service_fee'))->toBe($quote->json('data.combined_service_fee'))
        ->and($created->json('data.parcels.0.allocated_fee'))->toBe('25.00')
        ->and($created->json('data.parcels.1.allocated_fee'))->toBe('35.00')
        ->and($created->json('data.parcels.2.allocated_fee'))->toBe('25.00')
        ->and(collect($created->json('data.parcels'))->pluck('is_base_fee')->unique()->all())->toBe([false])
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);

    $store->settings()->update(['small_parcel_fee' => 30, 'medium_parcel_fee' => 40]);
    expect(Booking::findOrFail($created->json('data.id'))->service_fee)->toBe('85.00')
        ->and(Parcel::findOrFail($created->json('data.parcels.1.id'))->allocated_fee)->toBe('35.00');
});

it('prices every parcel at its full size fee with no covered parcel or bulk discount', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['small_parcel_fee' => 30, 'medium_parcel_fee' => 30]);

    $response = $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'walk_in', 'service_fee_payment_method' => 'cash',
        'parcels' => [
            ['size_category' => 'medium', 'content_category' => 'other', 'is_cod' => false],
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false],
        ],
    ])->assertOk();

    expect($response->json('data'))->not->toHaveKey('covered_parcel_index')
        ->and($response->json('data.combined_service_fee'))->toBe('60.00')
        ->and($response->json('data.line_items'))->toBe([
            ['parcel_index' => 0, 'size_category' => 'medium', 'allocated_fee' => '30.00'],
            ['parcel_index' => 1, 'size_category' => 'small', 'allocated_fee' => '30.00'],
        ]);
});

it('validates quote COD amounts and limits Deferred COD to on-demand COD parcels', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $token = bookingActor($shopper);
    // An all-Deferred On-Demand booking settles in cash at the counter, so its fee method is
    // cash; every other shape here still pays online.
    $quote = fn (array $parcel, string $type = 'on_demand') => $this->withToken($token)
        ->postJson("/api/v1/stores/{$store->id}/booking-quote", [
            'booking_type' => $type,
            'service_fee_payment_method' => ($parcel['is_cod'] ?? false) && ($parcel['deferred_cod_requested'] ?? false) && $type === 'on_demand'
                ? 'cash'
                : serviceFeeMethodFor($store, $type),
            'parcels' => [['size_category' => 'small', 'content_category' => 'other', ...$parcel]],
        ]);

    $quote(['is_cod' => false, 'cod_amount' => 0])->assertOk();
    $quote(['is_cod' => false, 'cod_amount' => null])->assertOk();
    $quote(['is_cod' => false, 'cod_amount' => 1])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_amount');
    $quote(['is_cod' => true, 'cod_amount' => 0])->assertUnprocessable()->assertJsonValidationErrors('parcels.0.cod_amount');
    $quote(['is_cod' => true, 'cod_amount' => '10.00', 'deferred_cod_requested' => true])->assertOk();
    $quote(['is_cod' => true, 'cod_amount' => '10.00', 'deferred_cod_requested' => true], 'walk_in')
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.deferred_cod_requested');
    $quote(['is_cod' => false, 'cod_amount' => 0, 'deferred_cod_requested' => true])
        ->assertUnprocessable()->assertJsonValidationErrors('parcels.0.deferred_cod_requested');
});

it('validates one to five immutable nested parcels and booking-type schedules', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['max_parcel_capacity' => 10]);
    $token = bookingActor($shopper);
    $payload = bulkPayload($store);
    $payload['parcels'] = array_fill(0, 6, ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false]);

    $this->withToken($token)->withHeader('Idempotency-Key', 'six-parcels')->postJson('/api/v1/bookings', $payload)
        ->assertUnprocessable()->assertJsonValidationErrors('parcels');

    $walkIn = bulkPayload($store);
    $walkIn['parcels'][0]['expected_from'] = now('Asia/Manila')->addDay()->toDateString();
    $walkIn['parcels'][0]['expected_until'] = now('Asia/Manila')->addDays(2)->toDateString();
    $this->withToken($token)->withHeader('Idempotency-Key', 'walk-in-schedule')->postJson('/api/v1/bookings', $walkIn)
        ->assertUnprocessable()->assertJsonValidationErrors(['parcels.0.expected_from', 'parcels.0.expected_until']);

    $singular = bulkPayload($store);
    $singular['parcel'] = $singular['parcels'][0];
    unset($singular['parcels']);
    $this->withToken($token)->withHeader('Idempotency-Key', 'singular-removed')->postJson('/api/v1/bookings', $singular)
        ->assertUnprocessable()->assertJsonValidationErrors(['parcels', 'parcel']);

    $associative = bulkPayload($store);
    $associative['parcels'] = ['first' => $associative['parcels'][0]];
    $this->withToken($token)->withHeader('Idempotency-Key', 'associative-parcels')->postJson('/api/v1/bookings', $associative)
        ->assertUnprocessable()->assertJsonValidationErrors('parcels');
});

it('rejects acceptance when a pre-scheduled parcel has no schedule', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($store)->create([
        'booking_type' => 'pre_scheduled',
        'status' => BookingStatus::Pending,
    ]);
    Parcel::factory()->for($booking)->create(['expected_from' => null, 'expected_until' => null]);

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', 'missing-pre-scheduled-time')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/accept")
        ->assertConflict()
        ->assertJsonPath('errors.domain.0', 'BOOKING_SCHEDULE_REQUIRED');

    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('requires the medium parcel fee to be at least the small parcel fee', function () {
    $store = Store::factory()->create();
    $hours = collect(range(1, 7))->map(fn (int $day): array => [
        'weekday' => $day, 'is_closed' => false, 'opens_at' => '08:00', 'closes_at' => '18:00',
    ])->all();
    $base = [
        'max_parcel_capacity' => 10,
        'deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '0.00',
        'digital_cod_prefunding_enabled' => false, 'cod_conversion_enabled' => false, 'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00', 'mixed_cod_funding_enabled' => false,
        'operating_hours' => $hours,
        'payment_methods' => [
            ['method' => 'cash', 'is_enabled' => true],
            ['method' => 'gcash', 'is_enabled' => false],
            ['method' => 'maya', 'is_enabled' => false],
        ],
    ];

    $this->withToken(bookingActor($store->owner->user))->patchJson('/api/v1/store-owner/store/settings', [
        ...$base, 'small_parcel_fee' => '35.00', 'medium_parcel_fee' => '34.99',
    ])->assertUnprocessable()->assertJsonValidationErrors('medium_parcel_fee');
    $this->withToken(bookingActor($store->owner->user))->patchJson('/api/v1/store-owner/store/settings', [
        ...$base, 'small_parcel_fee' => '35.00', 'medium_parcel_fee' => '35.00',
    ])->assertOk()->assertJsonPath('data.small_parcel_fee', '35.00')->assertJsonPath('data.medium_parcel_fee', '35.00');
});

it('rejects a combined Deferred COD request above the store cap', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => 1000]);
    $payload = bulkPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = 'cash';
    $payload['parcels'] = [
        ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => 600, 'deferred_cod_requested' => true],
        ['size_category' => 'medium', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => 500, 'deferred_cod_requested' => true],
    ];

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'deferred-combined-cap')->postJson('/api/v1/bookings', $payload)
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_NOT_ELIGIBLE');
});

it('receives and claims each parcel independently while completing the booking once all are terminal', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $owner = $store->owner->user;
    $payload = bulkPayload($store);
    $payload['parcels'] = array_slice($payload['parcels'], 0, 2);
    $created = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'bulk-lifecycle')->postJson('/api/v1/bookings', $payload)->assertCreated();
    $bookingId = $created->json('data.id');
    $parcelIds = collect($created->json('data.parcels'))->pluck('id')->all();

    $bookingQr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'bulk-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $bookingQr])->assertOk();
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'bulk-payment')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();

    foreach ($parcelIds as $index => $parcelId) {
        $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "receive-{$parcelId}")
            ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
                'receipt_photo' => UploadedFile::fake()->image("receipt-{$index}.jpg", 640, 480),
            ], ['Accept' => 'application/json'])->assertOk()->assertJsonPath("data.parcels.{$index}.status", 'received');
    }

    expect(StoreCreditLedgerEntry::query()->where('booking_id', $bookingId)->where('entry_type', 'parcel_debit')->count())->toBe(2)
        ->and(StoreCreditLedgerEntry::query()->whereIn('parcel_id', $parcelIds)->distinct()->count('parcel_id'))->toBe(2)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(2);

    foreach ($parcelIds as $index => $parcelId) {
        $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")->assertOk();
        $verification = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr->json('data.qr_payload')])->assertCreated();
        $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "complete-{$parcelId}")
            ->postJson('/api/v1/store-owner/claim-verifications/'.$verification->json('data.id').'/complete')->assertOk();
        expect(Booking::findOrFail($bookingId)->status)->toBe($index === 0 ? BookingStatus::Active : BookingStatus::Completed);
    }

    expect($store->fresh()->settings->current_parcel_count)->toBe(0);
});

it('protects nested parcel routes from booking and parcel mismatches', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['max_parcel_capacity' => 10]);
    $token = bookingActor($shopper);
    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'mismatch-one')->postJson('/api/v1/bookings', bulkPayload($store))->assertCreated();
    $second = $this->withToken($token)->withHeader('Idempotency-Key', 'mismatch-two')->postJson('/api/v1/bookings', bulkPayload($store))->assertCreated();

    $this->withToken($token)->getJson("/api/v1/bookings/{$first->json('data.id')}/parcels/{$second->json('data.parcels.0.id')}/claim-qr")->assertNotFound();
});

it('completes a mixed claimed and expired booking when its last pending parcel expires', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($store)->create(['status' => BookingStatus::Active]);
    Parcel::factory()->for($booking)->create(['position' => 1, 'status' => ParcelStatus::Claimed, 'claimed_at' => now()]);
    Parcel::factory()->for($booking)->create(['position' => 2, 'status' => ParcelStatus::Pending, 'reservation_expires_at' => now()->subMinute()]);
    $store->settings()->update(['reserved_parcel_count' => 1]);

    expect(app(ExpireBookings::class)->handleDue())->toBe(1)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Completed)
        ->and($booking->fresh()->parcels()->where('status', ParcelStatus::Expired->value)->count())->toBe(1)
        ->and($booking->fresh()->parcels()->where('position', 2)->value('status'))->toBe(ParcelStatus::Expired)
        ->and($booking->fresh()->parcels()->where('position', 1)->value('status'))->toBe(ParcelStatus::Claimed)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});
