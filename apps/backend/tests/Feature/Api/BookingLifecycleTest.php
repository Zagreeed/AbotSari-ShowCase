<?php

use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Models\Booking;
use App\Models\Notification;
use App\Models\OutboxEvent;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('runs the accepted booking through receipt verification and claim exactly once', function () {
    Storage::fake('local');

    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $owner = $store->owner->user;

    $created = $this->withToken(bookingActor($shopper))
        ->withHeader('Idempotency-Key', 'booking-lifecycle-create')
        ->postJson('/api/v1/bookings', bookingPayload($store))
        ->assertCreated()
        ->assertJsonPath('data.status', BookingStatus::Pending->value)
        ->assertJsonPath('data.parcels.0.courier_name', 'LBC');

    $bookingId = $created->json('data.id');
    $parcelId = $created->json('data.parcels.0.id');
    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0);

    $receipt = $this->withToken(bookingActor($owner))
        ->withHeader('Idempotency-Key', 'booking-lifecycle-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertOk()
        ->assertJsonPath('data.status', BookingStatus::PaymentRequired->value);

    expect($store->fresh()->settings->reserved_parcel_count)->toBe(1)
        ->and($store->settings->current_parcel_count)->toBe(0);

    payOnline($shopper, $owner, $bookingId, 'booking-lifecycle-payment');
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Active);

    $receipt = $this->withToken(bookingActor($owner))
        ->withHeader('Idempotency-Key', 'booking-lifecycle-receive')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", ['receipt_photo' => UploadedFile::fake()->image('receipt.jpg', 640, 480)], ['Accept' => 'application/json'])
        ->assertOk()->assertJsonPath('data.parcels.0.status', ParcelStatus::Received->value);

    $privateFile = PrivateFile::query()->firstOrFail();
    $receipt->assertJsonMissing(['path' => $privateFile->path]);
    expect($privateFile->metadata['metadata_stripped'])->toBeTrue();
    Storage::disk('local')->assertExists($privateFile->path);

    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(1);

    $credential = $this->withToken(bookingActor($shopper))
        ->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")
        ->assertOk()
        ->assertJsonStructure(['data' => ['qr_payload', 'generation', 'expires_at']]);

    $verification = $this->withToken(bookingActor($owner))
        ->postJson('/api/v1/store-owner/claim-verifications', [
            'qr_payload' => $credential->json('data.qr_payload'),
        ])
        ->assertCreated()
        ->assertJsonPath('data.result', 'valid');

    // The verification window's start and end, so the owner's countdown can draw its arc.
    expect(now()->parse($verification->json('data.verified_at'))
        ->diffInMinutes(now()->parse($verification->json('data.expires_at'))))
        // The two timestamps are separate now() calls, truncated to seconds: allow one second.
        ->toBeBetween(config('booking.claim_verification_ttl_minutes'), config('booking.claim_verification_ttl_minutes') + 1 / 60);

    $verificationId = $verification->json('data.id');

    $this->withToken(bookingActor($owner))
        ->withHeader('Idempotency-Key', 'booking-lifecycle-complete')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertOk()
        ->assertJsonPath('data.result', 'completed');

    $this->withToken(bookingActor($owner))
        ->withHeader('Idempotency-Key', 'booking-lifecycle-complete')
        ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertOk()
        ->assertJsonPath('data.result', 'completed');

    expect($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and($store->bookings()->first()->status)->toBe(BookingStatus::Completed)
        ->and($store->bookings()->first()->parcels()->first()->status)->toBe(ParcelStatus::Claimed);

    // The party who acted gets an in-app result, never a push; one push per moment for the other.
    $types = fn (User $user) => Notification::query()->where('recipient_user_id', $user->id)->orderBy('id')->pluck('type')->all();
    expect($types($shopper))->toBe(['booking.confirmed', 'booking.accepted', 'payment.reference.confirmed', 'parcel.received', 'claim_qr.ready', 'booking.completed'])
        ->and($types($owner))->toBe(['booking.submitted', 'payment.reference.submitted'])
        ->and(Notification::query()->where('type', 'payment.reference.confirmed')->value('message'))->toBe("Payment confirmed. Booking #{$bookingId} is now active.")
        ->and(OutboxEvent::query()->where('event_type', 'notification.push')->count())->toBe(8);
});

it('refuses a booking paid through a wallet other than cash, GCash or Maya', function (string $wallet) {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$wallet}-create")
        ->postJson('/api/v1/bookings', [...bookingPayload($store), 'service_fee_payment_method' => $wallet])
        ->assertUnprocessable()->assertJsonValidationErrors('service_fee_payment_method');
    expect(Booking::query()->count())->toBe(0);
})->with(['shopeepay', 'grabpay', 'gotyme', 'coins_ph']);

it('does not alert the owner when a shopper books a walk-in', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();

    $this->withToken(bookingActor($shopper))
        ->withHeader('Idempotency-Key', 'walk-in-no-owner-alert')
        ->postJson('/api/v1/bookings', bulkPayload($store))
        ->assertCreated();

    expect(Notification::query()->where('recipient_user_id', $store->owner->user_id)->count())->toBe(0)
        ->and(Notification::query()->where('recipient_user_id', $shopper->id)->pluck('type')->all())->toBe(['booking.confirmed']);
});

it('requires idempotency and rejects reuse with another normalized payload', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $token = bookingActor($shopper);

    $this->withToken($token)->postJson('/api/v1/bookings', bookingPayload($store))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('Idempotency-Key');

    $this->withToken($token)
        ->withHeader('Idempotency-Key', 'same-key')
        ->postJson('/api/v1/bookings', bookingPayload($store))
        ->assertCreated();

    $changed = bookingPayload($store);
    $changed['notes'] = 'Different';

    $this->withToken($token)
        ->withHeader('Idempotency-Key', 'same-key')
        ->postJson('/api/v1/bookings', $changed)
        ->assertStatus(409)
        ->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');
});
