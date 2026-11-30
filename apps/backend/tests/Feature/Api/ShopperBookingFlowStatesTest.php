<?php

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/*
 * The server conditions behind each state of the Online Shopper booking flow
 * (design/store-owner-canvas/redesign/shopper-booking.notes.md, functionality map round 2), and the
 * flow's three shopper mutations: Send request, Cancel, and Send for checking.
 */

uses(RefreshDatabase::class);

function sbShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

function sbCreate(User $shopper, Store $store, string $type, string $key): int
{
    return test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', $key)
        ->postJson('/api/v1/bookings', bookingPayload($store, $type))->assertCreated()->json('data.id');
}

function sbAccept(Store $store, int $id, string $key, array $body = []): void
{
    test()->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept", $body)->assertOk();
}

function sbGet(User $shopper, int $id)
{
    return test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}")->assertOk();
}

it('serves the deferred COD terms behind type-on-demand and pay-deferred', function () {
    $store = Store::factory()->create();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '1000.00', 'deferred_cod_premium_rate' => '3.00']);

    $this->withToken(bookingActor(sbShopper()))->getJson("/api/v1/stores/{$store->id}")->assertOk()
        ->assertJsonPath('data.cod_options.deferred_cod_enabled', true)
        ->assertJsonPath('data.cod_options.max_deferred_cod_amount', '1000.00')
        ->assertJsonPath('data.cod_options.deferred_cod_premium_rate', '3.00')
        ->assertJsonPath('data.payment_methods', ['cash'])
        ->assertJsonPath('data.small_parcel_fee', '25.00')
        ->assertJsonPath('data.medium_parcel_fee', '35.00');
});

it('gives On-Demand a ten-minute answer window the store cannot answer after, then expires it', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'on_demand', 'od-create');

    $booking = sbGet($shopper, $id)
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.allowed_actions', ['cancel']);
    expect(round(CarbonImmutable::parse($booking->json('data.created_at'))->diffInMinutes(CarbonImmutable::parse($booking->json('data.response_deadline_at')))))->toEqual((float) config('booking.on_demand_response_minutes'));

    // sent-window-closed: still pending on screen, but the store can no longer accept.
    $this->travel(11)->minutes();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'od-late-accept')
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertConflict();

    $this->artisan('bookings:expire')->assertSuccessful();
    sbGet($shopper, $id)->assertJsonPath('data.status', 'expired')
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.expired_at', fn ($at) => $at !== null);
});

it('issues a Walk-In booking QR that stops being served once it expires, and the booking expires with it', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'walk_in', 'wi-create');

    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/booking-qr")->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private');
    expect($qr->json('data.booking_qr'))->toBeString()->not->toBeEmpty()
        ->and(round(now()->diffInHours(CarbonImmutable::parse($qr->json('data.expires_at')))))->toEqual((float) config('booking.booking_qr_ttl_hours'));

    $this->travel(config('booking.booking_qr_ttl_hours') + 1)->hours();
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/booking-qr")->assertNotFound();
    $this->artisan('bookings:expire')->assertSuccessful();
    sbGet($shopper, $id)->assertJsonPath('data.status', 'expired');
});

it('serves pay-wallet: a due time, the store account, the obligations, and submit and cancel', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'pre_scheduled', 'pay-create');
    sbAccept($store, $id, 'pay-accept');

    $booking = sbGet($shopper, $id)
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.payment_receiver_instructions.0.provider', 'gcash')
        ->assertJsonPath('data.allowed_actions', ['submit_payment', 'cancel']);
    expect($booking->json('data.payment_due_at'))->not->toBeNull()
        ->and($booking->json('data.accepted_at'))->not->toBeNull()
        ->and($booking->json('data.payment_obligations'))->not->toBeEmpty()
        ->and($booking->json('data.payment_outstanding'))->not->toBeNull();
});

it('serves pay-cash: a cash Walk-In has nothing to submit, only cancel', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'walk_in', 'cash-create');
    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/booking-qr")->json('data.booking_qr');
    sbAccept($store, $id, 'cash-accept', ['booking_qr' => $qr]);

    sbGet($shopper, $id)->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.service_fee_payment_method', 'cash')
        ->assertJsonPath('data.allowed_actions', ['cancel']);
});

it('serves pay-in-review and pay-rejected, with the rejection reason and time on the shopper side', function () {
    Storage::fake('local');
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'pre_scheduled', 'rev-create');
    sbAccept($store, $id, 'rev-accept');

    $reference = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'rev-submit')
        ->postJson("/api/v1/bookings/{$id}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GC-REVIEW-1'])
        ->assertCreated()->json('data.id');
    sbGet($shopper, $id)->assertJsonPath('data.payment_review_state.is_paused', true)
        ->assertJsonPath('data.open_payment_references.0.id', $reference);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'rev-reject')
        ->postJson("/api/v1/store-owner/payment-references/{$reference}/reject", ['reason' => 'Reference does not match'])->assertOk();

    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/payment-references")->assertOk()
        ->assertJsonPath('data.0.status', 'rejected')
        ->assertJsonPath('data.0.rejection_reason', 'Reference does not match')
        ->assertJsonPath('data.0.rejected_at', fn ($at) => $at !== null);
    expect(sbGet($shopper, $id)->json('data.payment_correction_due_at'))->not->toBeNull();
});

it('cancels a booking whose payment window passed, as payment_expired, never as expired', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'pre_scheduled', 'late-create');
    sbAccept($store, $id, 'late-accept');

    $this->travelTo(Booking::findOrFail($id)->payment_due_at->addMinute());
    $this->artisan('bookings:expire')->assertSuccessful();

    sbGet($shopper, $id)->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.cancellation_reason', 'payment_expired')
        ->assertJsonPath('data.allowed_actions', []);
});

it('serves ended-declined with the store reason quoted', function () {
    $shopper = sbShopper();
    $store = Store::factory()->create();
    $id = sbCreate($shopper, $store, 'pre_scheduled', 'dec-create');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'dec-decline')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'My shelf is full until Saturday'])->assertOk();

    sbGet($shopper, $id)->assertJsonPath('data.status', 'declined')
        ->assertJsonPath('data.decision_reason', 'My shelf is full until Saturday')
        ->assertJsonPath('data.declined_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.allowed_actions', []);
});

describe('Cancel request / Cancel booking', function () {
    it('cancels a pending request and a booking waiting on payment', function (bool $accepted) {
        $shopper = sbShopper();
        $store = Store::factory()->create();
        $id = sbCreate($shopper, $store, 'pre_scheduled', 'c-create');
        if ($accepted) {
            sbAccept($store, $id, 'c-accept');
        }

        $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'c-cancel')
            ->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Cancelled by shopper'])->assertOk()
            ->assertJsonPath('data.status', BookingStatus::Cancelled->value)
            ->assertJsonPath('data.cancellation_reason', 'Cancelled by shopper')
            ->assertJsonPath('data.allowed_actions', []);
    })->with(['pending' => false, 'payment required' => true]);

    it('refuses a reason that is too short', function () {
        $shopper = sbShopper();
        $id = sbCreate($shopper, Store::factory()->create(), 'pre_scheduled', 'c-short-create');

        $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'c-short')
            ->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'no'])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
        expect(Booking::findOrFail($id)->status)->toBe(BookingStatus::Pending);
    });

    it("hides another shopper's booking and refuses the store owner", function () {
        $store = Store::factory()->create();
        $id = sbCreate(sbShopper(), $store, 'pre_scheduled', 'c-other-create');

        $this->withToken(bookingActor(sbShopper()))->withHeader('Idempotency-Key', 'c-other')
            ->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Not mine to cancel'])->assertNotFound();
        $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'c-owner')
            ->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Not mine to cancel'])->assertForbidden();
        expect(Booking::findOrFail($id)->status)->toBe(BookingStatus::Pending);
    });

    it('refuses to cancel a booking that is already active', function () {
        $shopper = sbShopper();
        $store = Store::factory()->create();
        $id = sbCreate($shopper, $store, 'pre_scheduled', 'c-active-create');
        sbAccept($store, $id, 'c-active-accept');
        payOnline($shopper, $store->owner->user, $id, 'c-active');

        $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'c-active-cancel')
            ->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Changed my mind'])->assertConflict();
        expect(Booking::findOrFail($id)->status)->toBe(BookingStatus::Active);
    });
});

describe('Send for checking', function () {
    beforeEach(function () {
        Storage::fake('local');
        $this->shopper = sbShopper();
        $this->store = Store::factory()->create();
        $this->bookingId = sbCreate($this->shopper, $this->store, 'pre_scheduled', 'r-create');
        sbAccept($this->store, $this->bookingId, 'r-accept');
    });

    it('takes a screenshot with a reference and lists it for the shopper', function () {
        $this->withToken(bookingActor($this->shopper))->withHeader('Idempotency-Key', 'r-ok')
            ->post("/api/v1/bookings/{$this->bookingId}/payment-references", [
                'payment_method' => 'gcash', 'external_reference' => 'GC-1001',
                'proof' => UploadedFile::fake()->image('receipt.png'),
            ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('data.status', 'submitted');

        $this->withToken(bookingActor($this->shopper))->getJson("/api/v1/bookings/{$this->bookingId}/payment-references")
            ->assertOk()->assertJsonCount(1, 'data');
    });

    it('refuses cash, and a receipt with neither a screenshot nor a reference', function (array $body, string $field) {
        $this->withToken(bookingActor($this->shopper))->withHeader('Idempotency-Key', 'r-bad')
            ->postJson("/api/v1/bookings/{$this->bookingId}/payment-references", $body)
            ->assertUnprocessable()->assertJsonValidationErrors($field);
    })->with([
        'cash' => [['payment_method' => 'cash', 'external_reference' => 'CASH-1'], 'payment_method'],
        'nothing to check' => [['payment_method' => 'gcash'], 'external_reference'],
        'a dropped wallet' => [['payment_method' => 'shopeepay', 'external_reference' => 'SP-1'], 'payment_method'],
    ]);

    it("hides another shopper's booking from the receipt routes", function () {
        $other = sbShopper();
        $reference = $this->withToken(bookingActor($this->shopper))->withHeader('Idempotency-Key', 'r-mine')
            ->postJson("/api/v1/bookings/{$this->bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GC-2002'])
            ->assertCreated()->json('data.id');

        $this->withToken(bookingActor($other))->withHeader('Idempotency-Key', 'r-other')
            ->postJson("/api/v1/bookings/{$this->bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GC-3003'])
            ->assertNotFound();
        $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$this->bookingId}/payment-references")->assertNotFound();
        $this->withToken(bookingActor($other))->get("/api/v1/bookings/{$this->bookingId}/payment-references/{$reference}/proof")->assertNotFound();
        $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$this->bookingId}/booking-qr")->assertNotFound();
    });
});
