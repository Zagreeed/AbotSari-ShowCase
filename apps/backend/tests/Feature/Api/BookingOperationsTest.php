<?php

use App\Enums\BookingStatus;
use App\Enums\CodFundingMode;
use App\Enums\DeferredCodStatus;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('isolates shopper monitoring and supports cancellation timelines and notifications', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $other = User::factory()->shopper()->create();
    $other->shopperProfile()->create();
    $store = Store::factory()->create();

    $created = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'monitor-create')
        ->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated();
    $id = $created->json('data.id');

    $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$id}")->assertNotFound();
    $this->getJson('/api/v1/bookings')->assertOk()->assertJsonCount(0, 'data');

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/bookings?status=pending&booking_type=pre_scheduled')
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonStructure(['data', 'links', 'meta']);

    $this->withHeader('Idempotency-Key', 'monitor-cancel')->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Delivery was rerouted'])
        ->assertOk()->assertJsonPath('data.status', BookingStatus::Cancelled->value);
    $this->getJson("/api/v1/bookings/{$id}/timeline")->assertOk()->assertJsonFragment(['type' => 'booking.cancelled']);

    $notifications = $this->getJson('/api/v1/notifications')->assertOk()->assertJsonStructure(['data', 'links', 'meta']);
    $notificationId = $shopper->notifications()->latest()->value('id');
    expect($notificationId)->not->toBeNull();
    $this->patchJson("/api/v1/notifications/{$notificationId}/read")->assertOk()->assertJsonPath('data.id', $notificationId);
    $this->postJson('/api/v1/notifications/read-all')->assertOk();
});

it('stores renders and filters payment-required bookings without changing current transitions', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create([
        'status' => BookingStatus::PaymentRequired,
        'accepted_at' => now(),
    ]);
    Parcel::factory()->for($booking)->create();

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/bookings?status=payment_required')
        ->assertOk()
        ->assertHeaderContains('Cache-Control', 'no-store')
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $booking->id)
        ->assertJsonPath('data.0.status', 'payment_required')
        ->assertJsonPath('data.0.allowed_actions', ['cancel']);

    $payload = bookingPayload($store);
    $this->withHeader('Idempotency-Key', 'phase-one-current-transition')->postJson('/api/v1/bookings', $payload)
        ->assertCreated()
        ->assertJsonPath('data.status', BookingStatus::Pending->value);
});

it('serializes legacy COD bookings with unknown payment totals in booking lists', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create([
        'payment_workflow_version' => 1,
    ]);
    Parcel::factory()->for($booking)->create([
        'is_cod' => true,
        'cod_amount' => '125.50',
        'cod_funding_mode' => CodFundingMode::LegacyUnspecified,
        'cod_conversion_fee' => null,
        'digital_expected_total' => null,
        'cash_expected_total' => null,
    ]);

    $expectedTotals = [
        'service_fee' => $booking->service_fee,
        'cod_amount' => '125.50',
        'cod_conversion_fee' => null,
        'digital_due' => null,
        'cash_due' => null,
        'grand_total' => null,
    ];

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/bookings')
        ->assertOk()
        ->assertJsonPath('data.0.payment_breakdown.totals', $expectedTotals)
        ->assertJsonPath('data.0.payment_breakdown.parcels.0.cod_funding_mode', 'legacy_unspecified')
        ->assertJsonPath('data.0.payment_breakdown.parcels.0.digital_expected_total', null);

    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/bookings')
        ->assertOk()
        ->assertJsonPath('data.0.payment_breakdown.totals', $expectedTotals);
});

it('expires pending requests and active reservations without touching received parcels', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();

    $onDemand = bookingPayload($store, 'on_demand');
    $pendingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'expire-pending')
        ->postJson('/api/v1/bookings', $onDemand)->assertCreated()->json('data.id');
    Booking::whereKey($pendingId)->update(['response_deadline_at' => now()->subSecond()]);

    $walkIn = bookingPayload($store, 'walk_in');
    $walkInId = $this->withHeader('Idempotency-Key', 'expire-walk-in')->postJson('/api/v1/bookings', $walkIn)->assertCreated()->json('data.id');
    Booking::findOrFail($walkInId)->bookingCredentials()->update(['expires_at' => now()->subSecond()]);

    $this->artisan('bookings:expire')->assertSuccessful();

    expect(Booking::find($pendingId)->status)->toBe(BookingStatus::Expired)
        ->and(Booking::find($walkInId)->status)->toBe(BookingStatus::Expired)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('enforces Deferred COD reimbursement before claim completion', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '500.00']);
    $store->paymentMethods()->create([
        'method' => 'gcash',
        'is_enabled' => true,
        'account_identifier' => '09171234567',
        'instructions' => 'Send the exact reimbursement total.',
    ]);
    $owner = $store->owner->user;
    $payload = bookingPayload($store, 'on_demand');
    // Every COD parcel deferred, so the booking settles entirely in cash at the counter.
    $payload['service_fee_payment_method'] = 'cash';
    $payload['parcels'][0]['deferred_cod_requested'] = true;
    $payload['parcels'][0]['is_cod'] = true;
    $payload['parcels'][0]['cod_amount'] = '125.00';

    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'deferred-create')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->assertJsonPath('data.parcels.0.deferred_cod.status', DeferredCodStatus::Pending->value);
    $id = $id->json('data.id');
    $parcelId = Booking::findOrFail($id)->parcels()->value('id');

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'deferred-accept')
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertOk();
    // Nothing is owed before activation, so acceptance alone activates the booking: there is no
    // payment step between the owner saying yes and the parcel being ready to pick up.
    expect(Booking::findOrFail($id)->status)->toBe(BookingStatus::Active);
    $this->withHeader('Idempotency-Key', 'deferred-paid')->postJson("/api/v1/store-owner/bookings/{$id}/parcels/{$parcelId}/deferred-cod/mark-paid")
        ->assertOk()->assertJsonPath('data.status', DeferredCodStatus::PaidByStore->value);
    $this->withHeader('Idempotency-Key', 'deferred-receive')->post("/api/v1/store-owner/bookings/{$id}/parcels/{$parcelId}/receive", [
        'receipt_photo' => UploadedFile::fake()->image('cod.jpg', 640, 480),
    ], ['Accept' => 'application/json'])->assertOk();

    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/parcels/{$parcelId}/claim-qr")->assertOk()->json('data.qr_payload');
    $verificationId = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()->json('data.id');
    $this->withHeader('Idempotency-Key', 'deferred-complete')->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'DEFERRED_COD_REIMBURSEMENT_REQUIRED');

    // One cash payment at the counter covers the service fee, the principal and the premium.
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'deferred-confirm')
        ->postJson("/api/v1/store-owner/bookings/{$id}/parcels/{$parcelId}/deferred-cod/confirm-reimbursement", ['payment_method' => 'cash'])
        ->assertOk()->assertJsonPath('data.status', DeferredCodStatus::Reimbursed->value);
    $this->withHeader('Idempotency-Key', 'deferred-complete')->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
        ->assertOk()->assertJsonPath('data.result', 'completed');
});

it('returns a generic invalid result for malformed and wrong-store QR scans', function () {
    $ownerStore = Store::factory()->create();
    $otherOwner = Store::factory()->create()->owner->user;

    $this->withToken(bookingActor($otherOwner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => 'abotsari_claim:v1:unknown'])
        ->assertOk()->assertExactJson(['data' => ['result' => 'invalid']]);
    $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => 'malformed'])
        ->assertOk()->assertExactJson(['data' => ['result' => 'invalid']]);

    expect($ownerStore->exists)->toBeTrue()
        ->and(AuditLog::query()->where('action', 'claim.verify')->where('outcome', 'failed')->count())->toBe(2);
});
