<?php

use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/**
 * A pending Walk-In booking and the booking QR its shopper shows at the counter.
 *
 * @return array{0: Store, 1: User, 2: User, 3: int, 4: list<int>, 5: string}
 */
function scanWalkIn(string $key, int $parcels = 1, ?Store $store = null): array
{
    $store ??= Store::factory()->create();
    $shopper = User::factory()->shopper()->create(['first_name' => 'Paolo', 'last_name' => 'Lim']);
    $shopper->shopperProfile()->create();
    $payload = bulkPayload($store);
    $payload['parcels'] = array_slice($payload['parcels'], 0, $parcels);
    $created = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', $key)
        ->postJson('/api/v1/bookings', $payload)->assertCreated();
    $bookingId = $created->json('data.id');
    $qr = test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');

    return [$store, $store->owner->user, $shopper, $bookingId, collect($created->json('data.parcels'))->pluck('id')->all(), $qr];
}

/**
 * The same booking accepted, paid in cash and with every parcel received: held at the store.
 *
 * @return array{0: Store, 1: User, 2: User, 3: int, 4: list<int>}
 */
function scanHeld(string $key, int $parcels = 1): array
{
    Storage::fake('local');
    [$store, $owner, $shopper, $bookingId, $parcelIds, $qr] = scanWalkIn($key, $parcels);
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-accept")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertOk();
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-cash")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();
    foreach ($parcelIds as $parcelId) {
        test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-receive-{$parcelId}")
            ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
                'receipt_photo' => UploadedFile::fake()->image("{$parcelId}.jpg", 640, 480),
            ], ['Accept' => 'application/json'])->assertOk();
    }

    return [$store, $owner, $shopper, $bookingId, $parcelIds];
}

function scanClaimQr(User $shopper, int $bookingId, int $parcelId): string
{
    return test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")
        ->assertOk()->json('data.qr_payload');
}

// scan-booking -> scan-found
it('previews a pending Walk-In booking QR with no shopper or parcel details', function (): void {
    [, $owner, , $bookingId, , $qr] = scanWalkIn('preview-valid', 2);

    $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertExactJson(['data' => [
            'valid' => true,
            'booking_id' => $bookingId,
            'booking_type' => 'walk_in',
            'parcel_count' => 2,
            'service_fee' => Booking::findOrFail($bookingId)->service_fee,
            'currency' => 'PHP',
        ]]);

    // scan-found then reads the owner's view of the booking for the name the card leads with.
    $this->getJson("/api/v1/store-owner/bookings/{$bookingId}")
        ->assertOk()
        ->assertJsonPath('data.shopper.first_name', 'Paolo')
        ->assertJsonPath('data.shopper.last_initial', 'L.')
        ->assertJsonPath('data.parcel_summary.total', 2);
});

// scan-booking -> bad booking QR
it('answers valid false for another store, a pickup QR, garbage and a used code', function (): void {
    [, $owner, $shopper, $bookingId, , $qr] = scanWalkIn('preview-invalid');
    [, $otherOwner] = scanWalkIn('preview-other');

    $this->withToken(bookingActor($otherOwner))->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
    $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => 'abotsari_claim:v1:'.str_repeat('a', 40)])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
    $this->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => 'not-a-code'])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);

    $this->withHeader('Idempotency-Key', 'preview-invalid-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertOk();
    $this->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
});

it('validates the booking QR preview and rate limits it per owner', function (): void {
    [, $owner] = scanWalkIn('preview-limit');

    $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/booking-acceptances', [])
        ->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
    foreach (range(2, 30) as $attempt) {
        $this->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => "junk-{$attempt}"])->assertOk();
    }
    $this->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => 'junk-31'])
        ->assertTooManyRequests()->assertHeader('Retry-After');
});

// review-walk-in: Accept booking
it('accepts a Walk-In from its QR into a cash payment window, and only for its own store', function (): void {
    [, $owner, , $bookingId, , $qr] = scanWalkIn('accept');
    [, $otherOwner] = scanWalkIn('accept-other');

    $this->withToken(bookingActor($otherOwner))->withHeader('Idempotency-Key', 'accept-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertNotFound();
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'accept-missing-qr')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
    $this->withHeader('Idempotency-Key', 'accept-ok')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])
        ->assertOk()
        ->assertJsonPath('data.status', BookingStatus::PaymentRequired->value)
        ->assertJsonPath('data.service_fee_payment_method', 'cash')
        ->assertJsonPath('data.payment_due_at', fn ($at) => $at !== null);
});

// review-walk-in: Decline request
it('declines a Walk-In with a reason, and only for its own store', function (): void {
    [, $owner, , $bookingId, , $qr] = scanWalkIn('decline');
    [, $otherOwner] = scanWalkIn('decline-other');

    $this->withToken(bookingActor($otherOwner))->withHeader('Idempotency-Key', 'decline-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/decline", ['reason' => 'No room today', 'booking_qr' => $qr])->assertNotFound();
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'decline-short')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/decline", ['reason' => 'no', 'booking_qr' => $qr])
        ->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->withHeader('Idempotency-Key', 'decline-ok')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/decline", ['reason' => 'No room today', 'booking_qr' => $qr])
        ->assertOk()->assertJsonPath('data.status', BookingStatus::Declined->value);
});

// awaiting-walk-in: Confirm cash & activate
it('confirms Walk-In cash before the deadline and refuses it after', function (): void {
    [, $owner, , $bookingId, , $qr] = scanWalkIn('cash');
    [, $lateOwner, , $lateId, , $lateQr] = scanWalkIn('cash-late');
    [, $otherOwner] = scanWalkIn('cash-other');
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cash-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertOk();
    $this->withToken(bookingActor($lateOwner))->withHeader('Idempotency-Key', 'cash-late-accept')
        ->postJson("/api/v1/store-owner/bookings/{$lateId}/accept", ['booking_qr' => $lateQr])->assertOk();

    $this->withToken(bookingActor($otherOwner))->withHeader('Idempotency-Key', 'cash-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertNotFound();
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cash-bad')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations", ['amount' => '25.00'])
        ->assertUnprocessable()->assertJsonValidationErrors('amount');
    $this->withHeader('Idempotency-Key', 'cash-ok')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")
        ->assertOk()->assertJsonPath('data.status', BookingStatus::Active->value);

    $this->travelTo(Booking::findOrFail($lateId)->payment_due_at->addMinute());
    $this->withToken(bookingActor($lateOwner))->withHeader('Idempotency-Key', 'cash-late')
        ->postJson("/api/v1/store-owner/bookings/{$lateId}/cash-confirmations")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'PAYMENT_DEADLINE_EXPIRED');
});

// scan-claim -> scan-single-verified (eligible), scan-invalid
it('verifies a held parcel as releasable and answers invalid for everything else', function (): void {
    [, $owner, $shopper, $bookingId, [$parcelId]] = scanHeld('verify');
    [, $otherOwner] = scanWalkIn('verify-other');
    $qr = scanClaimQr($shopper, $bookingId, $parcelId);

    $this->withToken(bookingActor($otherOwner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertOk()->assertExactJson(['data' => ['result' => 'invalid']]);
    $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => 'abotsari_booking:v1:nope'])
        ->assertOk()->assertExactJson(['data' => ['result' => 'invalid']]);
    $this->postJson('/api/v1/store-owner/claim-verifications', [])
        ->assertUnprocessable()->assertJsonValidationErrors('qr_payload');

    $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()
        ->assertJsonPath('data.result', 'valid')
        ->assertJsonPath('data.booking_id', $bookingId)
        ->assertJsonPath('data.parcel_id', $parcelId)
        ->assertJsonPath('data.parcel_status', 'received')
        ->assertJsonPath('data.release_eligibility', ['is_eligible' => true, 'blocking_reasons' => []]);

    // The claim QR lives 10 minutes; past that the same code is just invalid.
    $this->travel(11)->minutes();
    $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertOk()->assertExactJson(['data' => ['result' => 'invalid']]);
});

it('rate limits pickup QR scans at 30 a minute', function (): void {
    [, $owner] = scanWalkIn('verify-limit');

    $this->withToken(bookingActor($owner));
    foreach (range(1, 30) as $attempt) {
        $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => "junk-{$attempt}"])->assertOk();
    }
    $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => 'junk-31'])
        ->assertTooManyRequests()->assertHeader('Retry-After');
});

// scan-release-single: Confirm parcel release, and the expired verification
it('says the verification expired after two minutes and lets a fresh scan release it', function (): void {
    [, $owner, $shopper, $bookingId, [$parcelId]] = scanHeld('expire');
    $qr = scanClaimQr($shopper, $bookingId, $parcelId);
    $stale = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()->json('data.id');

    $this->travel(3)->minutes();
    $this->withHeader('Idempotency-Key', 'expire-stale')->postJson("/api/v1/store-owner/claim-verifications/{$stale}/complete")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CLAIM_VERIFICATION_EXPIRED');
    expect(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Received);

    $fresh = $this->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])->assertCreated()->json('data.id');
    $this->withHeader('Idempotency-Key', 'expire-fresh')->postJson("/api/v1/store-owner/claim-verifications/{$fresh}/complete")
        ->assertOk()->assertJsonPath('data.result', 'completed')->assertJsonPath('data.parcel_status', 'claimed');
});

it('refuses to complete another owner\'s verification or one sent without an idempotency key', function (): void {
    [, $owner, $shopper, $bookingId, [$parcelId]] = scanHeld('foreign');
    [, $otherOwner] = scanWalkIn('foreign-other');
    $qr = scanClaimQr($shopper, $bookingId, $parcelId);
    $id = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()->json('data.id');

    // withHeader() sticks across requests in a test, so drop the key the setup steps left behind.
    $this->withoutHeader('Idempotency-Key')->postJson("/api/v1/store-owner/claim-verifications/{$id}/complete")
        ->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    $this->withToken(bookingActor($otherOwner))->withHeader('Idempotency-Key', 'foreign-complete')
        ->postJson("/api/v1/store-owner/claim-verifications/{$id}/complete")->assertNotFound();
    expect(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Received);
});

// released-one-of-three, released-bulk
it('releases a three-parcel booking one parcel at a time with a release time per parcel', function (): void {
    [, $owner, $shopper, $bookingId, $parcelIds] = scanHeld('bulk', 3);

    foreach ($parcelIds as $index => $parcelId) {
        $this->travel(1)->minutes();
        $qr = scanClaimQr($shopper, $bookingId, $parcelId);
        $id = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
            ->assertCreated()->json('data.id');
        $this->withHeader('Idempotency-Key', "bulk-complete-{$parcelId}")
            ->postJson("/api/v1/store-owner/claim-verifications/{$id}/complete")->assertOk();

        $booking = $this->getJson("/api/v1/store-owner/bookings/{$bookingId}")->assertOk();
        $booking->assertJsonPath('data.parcel_summary.claimed', $index + 1)
            ->assertJsonPath('data.parcel_summary.received', 2 - $index)
            ->assertJsonPath('data.status', $index < 2 ? BookingStatus::Active->value : BookingStatus::Completed->value);
    }

    $times = collect($booking->json('data.parcels'))->pluck('claimed_at');
    expect($times->filter()->count())->toBe(3)
        ->and($times->unique()->count())->toBe(3)
        ->and($booking->json('data.completed_at'))->not->toBeNull();
});

// verified-but-blocked on a legacy booking: the scan names the same refusal the release returns
it('reports an unconfirmed legacy service fee at verify and refuses the release with its code', function (): void {
    [, $owner, $shopper, $bookingId, [$parcelId]] = scanHeld('legacy');
    Booking::query()->whereKey($bookingId)->update(['payment_workflow_version' => 1, 'payment_status' => PaymentStatus::Pending]);
    $qr = scanClaimQr($shopper, $bookingId, $parcelId);

    $id = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])
        ->assertCreated()
        ->assertJsonPath('data.release_eligibility.is_eligible', false)
        ->assertJsonPath('data.release_eligibility.blocking_reasons', ['service_fee_payment_required'])
        ->json('data.id');
    $this->withHeader('Idempotency-Key', 'legacy-complete')->postJson("/api/v1/store-owner/claim-verifications/{$id}/complete")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'SERVICE_FEE_PAYMENT_REQUIRED');
    expect(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Received);
});
