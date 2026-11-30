<?php

use App\Enums\BookingStatus;
use App\Enums\OutboxStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\OutboxEvent;
use App\Models\PaymentReference;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('supports immutable digital payment attempts with rejection resubmission confirmation and scoped proofs', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => 'encrypted']);
    $payload = bookingPayload($store);
    $payload['service_fee_payment_method'] = 'gcash';
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'digital-booking')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'digital-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk()->assertJsonPath('data.status', 'payment_required');

    $first = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'digital-attempt-1')
        ->post("/api/v1/bookings/{$bookingId}/payment-references", [
            'external_reference' => 'GCASH-001',
            'proof' => UploadedFile::fake()->image('proof.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertCreated()->assertJsonPath('data.status', 'submitted');
    $referenceId = $first->json('data.id');

    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/payment-references")
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.proof.path');
    $this->withToken(bookingActor($shopper))->get("/api/v1/bookings/{$bookingId}/payment-references/{$referenceId}/proof")
        ->assertOk()->assertHeader('content-type', 'image/jpeg');

    $otherStore = Store::factory()->create();
    $this->withToken(bookingActor($otherStore->owner->user))->getJson("/api/v1/store-owner/payment-references/{$referenceId}")->assertNotFound();

    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'reject-digital')
        ->postJson("/api/v1/store-owner/payment-references/{$referenceId}/reject", ['reason' => 'Reference not visible'])
        ->assertOk()->assertJsonPath('data.status', 'rejected');

    $secondId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'digital-attempt-2')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'GCASH-002'])
        ->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'confirm-digital')
        ->postJson("/api/v1/store-owner/payment-references/{$secondId}/confirm")
        ->assertOk()->assertJsonPath('data.status', 'confirmed');

    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/payment-references?status=confirmed")
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $secondId);

    expect(Booking::find($bookingId)->payment_status)->toBe(PaymentStatus::Confirmed)
        ->and(PaymentReference::where('booking_id', $bookingId)->count())->toBe(2);
});

it('provides the owner dashboard parcel queue receipt replacement and authorized private stream', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $payload = bookingPayload($store, 'walk_in');
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'custody-booking')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $parcelId = Booking::findOrFail($bookingId)->parcels()->value('id');
    $bookingQr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'custody-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $bookingQr])->assertOk();
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'custody-payment')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();

    $this->withToken($ownerToken)->getJson('/api/v1/store-owner/dashboard/summary')
        ->assertOk()->assertJsonPath('data.active_bookings', 1)->assertJsonStructure(['data' => ['credits']]);
    $this->withToken($ownerToken)->getJson('/api/v1/store-owner/parcels?status=pending')
        ->assertOk()->assertJsonCount(1, 'data');

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'custody-receive')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('first.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();
    $oldFile = PrivateFile::firstOrFail();

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'custody-replace')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo", [
            'receipt_photo' => UploadedFile::fake()->image('replacement.jpg', 800, 600),
        ], ['Accept' => 'application/json'])->assertOk();

    $this->withToken($ownerToken)->get("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo")
        ->assertOk()->assertHeader('content-type', 'image/jpeg');
    $currentFile = $store->bookings()->find($bookingId)->parcels()->first()->receiptPhoto;
    expect($currentFile->id)->not->toBe($oldFile->id);

    Storage::disk('local')->delete($currentFile->path);
    $this->withToken($ownerToken)->get("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo")
        ->assertNotFound();
});

it('keeps a committed replacement receipt when post-commit cleanup processing fails', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $payload = bookingPayload($store, 'walk_in');
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'cleanup-failure-booking')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $parcelId = Booking::findOrFail($bookingId)->parcels()->value('id');
    $bookingQr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'cleanup-failure-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $bookingQr])->assertOk();
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'cleanup-failure-payment')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'cleanup-failure-receive')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('old.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();

    OutboxEvent::updating(function (OutboxEvent $event): void {
        if ($event->status === OutboxStatus::Processing) {
            throw new RuntimeException('Forced post-commit cleanup failure.');
        }
    });

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'cleanup-failure-replace')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo", [
            'receipt_photo' => UploadedFile::fake()->image('new.jpg', 800, 600),
        ], ['Accept' => 'application/json'])->assertServerError();

    $currentPath = Booking::query()->findOrFail($bookingId)->parcels()->first()->receiptPhoto->path;
    Storage::disk('local')->assertExists($currentPath);
});

it('returns isolated terminal histories confirmed earnings and seven-day editable ratings', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'shopper_profile_id' => $shopper->shopperProfile->id,
        'store_id' => $store->id,
        'status' => BookingStatus::Completed,
        'payment_status' => PaymentStatus::Confirmed,
        'service_fee' => '40.00',
        'completed_at' => now(),
    ]);
    $booking->parcels()->create(['position' => 1, 'size_category' => 'small', 'content_category' => 'other', 'allocated_fee' => '40.00', 'is_base_fee' => true, 'status' => ParcelStatus::Claimed, 'claimed_at' => now()]);
    $booking->paymentReferences()->create([
        'purpose' => 'service_fee', 'submitted_by_user_id' => $shopper->id,
        'verified_by_user_id' => $store->owner->user_id, 'payment_method' => 'cash',
        'amount' => '40.00', 'currency' => 'PHP', 'status' => 'confirmed',
        'submitted_at' => now(), 'verified_at' => now(),
    ]);
    $other = User::factory()->shopper()->create();
    $other->shopperProfile()->create();

    $this->postJson("/api/v1/bookings/{$booking->id}/rating", ['score' => 5])->assertUnauthorized();
    $this->patchJson("/api/v1/bookings/{$booking->id}/rating", ['score' => 4])->assertUnauthorized();
    $this->withToken(bookingActor($other))->postJson("/api/v1/bookings/{$booking->id}/rating", ['score' => 5])->assertNotFound();
    $this->withToken(bookingActor($other))->patchJson("/api/v1/bookings/{$booking->id}/rating", ['score' => 4])->assertNotFound();

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/transactions')
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $booking->id);
    $this->withToken(bookingActor($other))->getJson("/api/v1/transactions/{$booking->id}")->assertNotFound();

    $rating = $this->withToken(bookingActor($shopper))->postJson("/api/v1/bookings/{$booking->id}/rating", [
        'score' => 5, 'comment' => 'Excellent service',
    ])->assertCreated()->assertJsonPath('data.score', 5);
    $this->withToken(bookingActor($shopper))->patchJson("/api/v1/bookings/{$booking->id}/rating", [
        'score' => 4, 'comment' => 'Still very good',
    ])->assertOk()->assertJsonPath('data.score', 4);
    $this->withToken(bookingActor($shopper))->patchJson("/api/v1/bookings/{$booking->id}/rating", [
        'score' => 4, 'comment' => ['not', 'a', 'string'],
    ])->assertUnprocessable()->assertJsonValidationErrors('comment');

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/transactions?from=not-a-date&to=also-not-a-date')
        ->assertUnprocessable()->assertJsonValidationErrors(['from', 'to']);

    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->getJson('/api/v1/store-owner/transactions')
        ->assertOk()->assertJsonCount(1, 'data');
    $this->withToken($ownerToken)->getJson('/api/v1/store-owner/earnings')
        ->assertOk()->assertJsonPath('data.total', '40.00')->assertJsonPath('data.currency', 'PHP');
    $this->withToken($ownerToken)->getJson('/api/v1/store-owner/ratings')
        ->assertOk()->assertJsonPath('meta.aggregate.average', 4)->assertJsonPath('data.0.id', $rating->json('data.id'));
});
