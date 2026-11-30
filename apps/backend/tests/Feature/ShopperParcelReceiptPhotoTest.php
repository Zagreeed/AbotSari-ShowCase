<?php

use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

// bookingActor() forgets the resolved guard, so every request re-mints its own actor's token
// rather than reusing one held in a variable across a switch.
it('streams the parcel receipt photo to the booking shopper and to nobody else', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $owner = $store->owner->user;
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'receipt-photo-booking')
        ->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated()->json('data.id');
    $parcelId = Booking::findOrFail($bookingId)->parcels()->value('id');
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'receipt-photo-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();
    payOnline($shopper, $owner, $bookingId, 'receipt-photo-payment');

    $route = "/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo";
    // Nothing has been received yet, so the resource says so and the stream has nothing to give.
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}")
        ->assertOk()->assertJsonPath('data.parcels.0.receipt_photo_available', false);
    $this->withToken(bookingActor($shopper))->get($route)->assertNotFound();

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'receipt-photo-receive')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('received.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();

    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}")
        ->assertOk()->assertJsonPath('data.parcels.0.receipt_photo_available', true)
        ->assertJsonMissingPath('data.parcels.0.receipt_photo_file_id');
    $this->withToken(bookingActor($shopper))->get($route)->assertOk()->assertHeader('content-type', 'image/jpeg');

    // Another shopper's token resolves no booking at all, so the parcel is never reached.
    $other = User::factory()->shopper()->create();
    $other->shopperProfile()->create();
    $this->withToken(bookingActor($other))->get($route)->assertNotFound();
    // The store owner has their own scoped route; this one is not it.
    $this->withToken(bookingActor($owner))->get($route)->assertNotFound();
});
