<?php

use App\Enums\AdjustmentStatus;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ClaimCredentialStatus;
use App\Enums\CodFundingMode;
use App\Enums\CourierSettlementStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\BookingEvent;
use App\Models\ClaimCredential;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\ParcelIssue;
use App\Models\PaymentAdjustment;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/**
 * A Walk-In booking accepted and paid in cash through the API: active, every parcel arriving.
 *
 * @return array{0: Store, 1: User, 2: int, 3: list<int>}
 */
function parcelsActive(string $key, int $parcels = 1, ?Store $store = null): array
{
    Storage::fake('local');
    $store ??= Store::factory()->create();
    $shopper = User::factory()->shopper()->create(['first_name' => 'Ana', 'last_name' => 'Reyes']);
    $shopper->shopperProfile()->create();
    $payload = bulkPayload($store);
    $payload['parcels'] = array_slice($payload['parcels'], 0, $parcels);
    $created = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', $key)->postJson('/api/v1/bookings', $payload)->assertCreated();
    $bookingId = $created->json('data.id');
    $qr = test()->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
    $owner = $store->owner->user;
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-accept")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertOk();
    test()->withHeader('Idempotency-Key', "{$key}-cash")->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();

    return [$store, $owner, $bookingId, collect($created->json('data.parcels'))->pluck('id')->all()];
}

function parcelsReceive(User $owner, int $bookingId, int $parcelId, string $key): TestResponse
{
    return test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', $key)
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image("{$key}.jpg", 640, 480),
        ], ['Accept' => 'application/json']);
}

/**
 * A v2 COD parcel on an active On-Demand booking with no courier settlement yet.
 *
 * @return array{0: Store, 1: Booking, 2: Parcel}
 */
function parcelsCod(ParcelStatus $status = ParcelStatus::Pending): array
{
    $store = Store::factory()->create();
    $store->settings()->update(['reserved_parcel_count' => 1, 'current_parcel_count' => $status === ParcelStatus::Received ? 1 : 0]);
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id,
        'booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Active, 'payment_workflow_version' => 2,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id, 'status' => $status, 'is_cod' => true, 'cod_amount' => '100.00',
        'cod_funding_mode' => CodFundingMode::Digital, 'digital_payment_provider' => PaymentMethod::Gcash,
        'digital_cod_amount' => '100.00', 'cod_conversion_rate' => '2.00', 'cod_conversion_fee' => '2.00',
        'digital_expected_total' => '102.00', 'reservation_expires_at' => now()->addHour(),
        'received_at' => $status === ParcelStatus::Received ? now() : null,
    ]);
    StoreCreditLedgerEntry::query()->create([
        'store_id' => $store->id, 'actor_user_id' => $store->owner->user_id, 'entry_type' => 'purchase_credit',
        'delta' => 10, 'source_key' => "parcels:test:credit:{$store->id}", 'occurred_at' => now(),
    ]);

    return [$store, $booking, $parcel];
}

/** A completed, service-fee-confirmed booking (legacy cash workflow) with the given parcels. */
function parcelsCompleted(Store $store, string $fee, array $parcels, string $completedAt, string $createdAt, string $first = 'Iris'): Booking
{
    $shopper = User::factory()->shopper()->create(['first_name' => $first, 'last_name' => 'Flores']);
    $shopper->shopperProfile()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'booking_type' => BookingType::WalkIn,
        'status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed, 'service_fee' => $fee,
        'completed_at' => CarbonImmutable::parse($completedAt), 'created_at' => CarbonImmutable::parse($createdAt),
    ]);
    $booking->paymentReferences()->create([
        'purpose' => 'service_fee', 'submitted_by_user_id' => $store->owner->user_id, 'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => 'cash', 'amount' => $fee, 'currency' => 'PHP', 'status' => 'confirmed', 'submitted_at' => now(), 'verified_at' => now(),
    ]);
    foreach ($parcels as $index => $parcel) {
        Parcel::factory()->create(['booking_id' => $booking->id, 'position' => $index + 1, ...$parcel]);
    }

    return $booking;
}

// active: the tally is counted exactly the way the cards are
it('counts held and arriving parcels the same way the active booking cards do', function (): void {
    [$store, $owner, $mixed, $mixedParcels] = parcelsActive('tally-mixed', 3);
    parcelsActive('tally-arriving', 1, $store);
    parcelsReceive($owner, $mixed, $mixedParcels[0], 'tally-r1')->assertOk();
    parcelsReceive($owner, $mixed, $mixedParcels[1], 'tally-r2')->assertOk();
    // A drifted capacity counter must not leak into the tally.
    $store->settings()->update(['current_parcel_count' => 9]);

    $summary = $this->withToken(bookingActor($owner))->getJson('/api/v1/store-owner/dashboard/summary')->assertOk();
    $cards = collect($this->getJson('/api/v1/store-owner/bookings?status=active&per_page=100')->assertOk()->json('data'));

    expect($summary->json('data.held_parcels'))->toBe(2)
        ->and($summary->json('data.pending_parcels'))->toBe(2)
        ->and($cards->sum('parcel_summary.received'))->toBe($summary->json('data.held_parcels'))
        ->and($cards->sum('parcel_summary.pending'))->toBe($summary->json('data.pending_parcels'));
});

it('names the shopper and booking type on the per-parcel queue', function (): void {
    [, $owner] = parcelsActive('queue');

    $this->withToken(bookingActor($owner))->getJson('/api/v1/store-owner/parcels')->assertOk()
        ->assertJsonPath('data.0.booking.booking_type', 'walk_in')
        ->assertJsonPath('data.0.booking.shopper.first_name', 'Ana')
        ->assertJsonPath('data.0.booking.shopper.last_initial', 'R.');
});

// history: Earned ₱88.00 = ₱75 fees + ₱13 kept conversion fee
it('counts kept COD conversion fees as earnings and leaves refunded ones out', function (): void {
    $store = Store::factory()->create();
    $booking = parcelsCompleted($store, '75.00', [
        ['status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => '650.00', 'cod_conversion_fee' => '13.00', 'claimed_at' => now()],
        // Refused before the courier was paid: its conversion fee was refunded.
        ['status' => ParcelStatus::Expired, 'is_cod' => true, 'cod_amount' => '200.00', 'cod_conversion_fee' => '4.00', 'expired_at' => now()],
    ], '2026-09-20 06:35:00', '2026-09-18 08:00:00');
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->getJson('/api/v1/store-owner/earnings')->assertOk()
        ->assertJsonPath('data.service_fee_total', '75.00')
        ->assertJsonPath('data.cod_conversion_fee_total', '13.00')
        ->assertJsonPath('data.total', '88.00');
    $this->getJson('/api/v1/store-owner/transactions?status=completed')->assertOk()
        ->assertJsonPath('data.0.earned', ['service_fee' => '75.00', 'cod_conversion_fee' => '13.00', 'total' => '88.00'])
        ->assertJsonPath('data.0.shopper.first_name', 'Iris');
    $this->getJson("/api/v1/store-owner/bookings/{$booking->id}")->assertOk()
        ->assertJsonPath('data.earned.total', '88.00');
});

it('lists completed history by completion time and filters out other terminal bookings', function (): void {
    $store = Store::factory()->create();
    $early = parcelsCompleted($store, '25.00', [['status' => ParcelStatus::Claimed]], '2026-09-21 02:00:00', '2026-09-10 08:00:00', 'Ben');
    $late = parcelsCompleted($store, '25.00', [['status' => ParcelStatus::Claimed]], '2026-09-19 02:00:00', '2026-09-15 08:00:00', 'Iris');
    Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Cancelled, 'cancelled_at' => now()]);
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->getJson('/api/v1/store-owner/transactions?status=completed')->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.id', $early->id)
        ->assertJsonPath('data.1.id', $late->id);
    $this->getJson('/api/v1/store-owner/transactions')->assertOk()->assertJsonCount(3, 'data');
});

it('never serves the store earnings to the shopper', function (): void {
    $store = Store::factory()->create();
    $booking = parcelsCompleted($store, '25.00', [['status' => ParcelStatus::Claimed]], '2026-09-21 02:00:00', '2026-09-10 08:00:00');
    $shopper = $booking->shopper->user;

    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$booking->id}")->assertOk()->assertJsonMissingPath('data.earned');
});

// received: Mark parcel as received
it('receives a parcel and serves the shopper even on a replayed receipt', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('receive');
    $photo = UploadedFile::fake()->image('label.jpg', 640, 480);
    $send = fn () => $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'receive-once')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", ['receipt_photo' => $photo], ['Accept' => 'application/json']);

    $send()->assertOk()->assertJsonPath('data.parcels.0.status', 'received')->assertJsonPath('data.shopper.first_name', 'Ana');
    $send()->assertOk()->assertJsonPath('data.parcels.0.status', 'received')->assertJsonPath('data.shopper.first_name', 'Ana');
});

it('refuses a receipt without a photo or for another owner\'s booking', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('receive-guard');
    $stranger = Store::factory()->create()->owner->user;

    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'receive-no-photo')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive")
        ->assertUnprocessable()->assertJsonValidationErrors('receipt_photo');
    parcelsReceive($stranger, $bookingId, $parcelId, 'receive-stranger')->assertNotFound();
    expect(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Pending);
});

// photo-added, Refused look: the reservation expired
it('refuses a receipt after the parcel reservation expired', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('receive-expired');
    Parcel::query()->whereKey($parcelId)->update(['reservation_expires_at' => now()->subMinute()]);

    parcelsReceive($owner, $bookingId, $parcelId, 'receive-late')
        ->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_RESPONSE_EXPIRED');
    expect(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Pending);
});

// cod-receive: the courier payment comes first
it('refuses to receive a COD parcel before the courier payment is recorded, then receives it after', function (): void {
    Storage::fake('local');
    [$store, $booking, $parcel] = parcelsCod();
    $owner = $store->owner->user;
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}";

    parcelsReceive($owner, $booking->id, $parcel->id, 'cod-early')
        ->assertConflict()->assertJsonPath('errors.domain.0', 'COURIER_SETTLEMENT_REQUIRED');
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'cod-pay')
        ->postJson("{$base}/courier-settlement/payment", ['actual_cod_amount' => '100.00'])
        ->assertOk()->assertJsonPath('data.status', 'paid')->assertJsonPath('data.actual_cod_amount', '100.00');
    parcelsReceive($owner, $booking->id, $parcel->id, 'cod-after')->assertOk()
        ->assertJsonPath('data.parcels.0.courier_settlement.status', 'paid');
});

it('validates the courier payment and hides it from another owner', function (): void {
    [$store, $booking, $parcel] = parcelsCod();
    $base = "/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/courier-settlement/payment";

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'cod-blank')
        ->postJson($base)->assertUnprocessable()->assertJsonValidationErrors('actual_cod_amount');
    $this->withToken(bookingActor(Store::factory()->create()->owner->user))->withHeader('Idempotency-Key', 'cod-stranger')
        ->postJson($base, ['actual_cod_amount' => '100.00'])->assertNotFound();
    expect($parcel->fresh()->courierSettlement)->toBeNull();
});

// photo-expanded: Retake or replace photo
it('replaces a received parcel photo but not an arriving one, and only for its own store', function (): void {
    [, $owner, $bookingId, $parcelIds] = parcelsActive('replace', 2);
    parcelsReceive($owner, $bookingId, $parcelIds[0], 'replace-receive')->assertOk();
    $replace = fn (User $user, int $parcelId, string $key, array $body) => $this->withToken(bookingActor($user))->withHeader('Idempotency-Key', $key)
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receipt-photo", $body, ['Accept' => 'application/json']);
    $image = fn () => ['receipt_photo' => UploadedFile::fake()->image('new.jpg', 800, 600)];

    $replace($owner, $parcelIds[0], 'replace-ok', $image())->assertOk()->assertJsonPath('data.shopper.first_name', 'Ana');
    $replace($owner, $parcelIds[1], 'replace-pending', $image())->assertConflict()->assertJsonPath('errors.domain.0', 'PARCEL_PHOTO_REPLACEMENT_CLOSED');
    $replace($owner, $parcelIds[0], 'replace-empty', [])->assertUnprocessable()->assertJsonValidationErrors('receipt_photo');
    $replace(Store::factory()->create()->owner->user, $parcelIds[0], 'replace-stranger', $image())->assertNotFound();
});

// parcel-arrival-issue: Save issue for review
it('records a delivery issue for review without touching custody, once per key', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('issue');
    $body = ['type' => 'wrong_recipient_or_tracking', 'presented_reference' => 'SP1046007', 'details' => 'The label shows a different reference.', 'evidence' => UploadedFile::fake()->image('label.jpg', 640, 480)];
    $send = fn () => $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'issue-once')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/issues", $body, ['Accept' => 'application/json']);

    $id = $send()->assertCreated()->assertJsonPath('data.type', 'wrong_recipient_or_tracking')->assertJsonPath('data.has_evidence', true)->json('data.id');
    $send()->assertCreated()->assertJsonPath('data.id', $id);

    expect(ParcelIssue::query()->count())->toBe(1)
        ->and(Parcel::findOrFail($parcelId)->status)->toBe(ParcelStatus::Pending)
        ->and(BookingEvent::query()->where('event_type', 'parcel.issue_reported')->count())->toBe(1);
    $this->getJson("/api/v1/store-owner/bookings/{$bookingId}")->assertOk()
        ->assertJsonPath('data.parcels.0.latest_issue.id', $id)
        ->assertJsonPath('data.parcels.0.latest_issue.type', 'wrong_recipient_or_tracking');
});

it('validates a delivery issue, refuses a received parcel and hides it from another owner', function (): void {
    [, $owner, $bookingId, $parcelIds] = parcelsActive('issue-guard', 2);
    parcelsReceive($owner, $bookingId, $parcelIds[1], 'issue-guard-receive')->assertOk();
    $report = fn (User $user, int $parcelId, string $key, array $body) => $this->withToken(bookingActor($user))->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/issues", $body);
    $valid = ['type' => 'damaged', 'details' => 'Box is crushed on one side.'];

    $report($owner, $parcelIds[0], 'issue-bad', ['type' => 'lost', 'details' => 'x'])->assertUnprocessable()->assertJsonValidationErrors(['type', 'details']);
    $report($owner, $parcelIds[1], 'issue-received', $valid)->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION');
    $report(Store::factory()->create()->owner->user, $parcelIds[0], 'issue-stranger', $valid)->assertNotFound();
    expect(ParcelIssue::query()->count())->toBe(0);
});

it('lets administrators read reported issues and their evidence, and nobody else', function (): void {
    [$store, $owner, $bookingId, [$parcelId]] = parcelsActive('issue-admin');
    $id = $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'issue-admin-report')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/issues", [
            'type' => 'too_large', 'details' => 'It will not fit the shelf.', 'evidence' => UploadedFile::fake()->image('box.jpg', 640, 480),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');

    $this->getJson('/api/v1/admin/parcel-issues')->assertForbidden();
    $this->withToken(adminToken(administrator()))->getJson("/api/v1/admin/parcel-issues?store_id={$store->id}&type=too_large")->assertOk()
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
    $this->get("/api/v1/admin/parcel-issues/{$id}/evidence")->assertOk();
});

// scan-release-*: verified is not releasable while the courier is unpaid, and a used verification cannot release twice
it('refuses the release of an unpaid COD parcel and a second completion of one verification', function (): void {
    [$store, $booking, $parcel] = parcelsCod(ParcelStatus::Received);
    $payload = 'abotsari_claim:v1:parcels-credential';
    ClaimCredential::query()->create([
        'parcel_id' => $parcel->id, 'token_hash' => hash('sha256', $payload), 'generation' => 1,
        'status' => ClaimCredentialStatus::Active, 'generated_at' => now(), 'expires_at' => now()->addMinutes(10),
    ]);
    $id = $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $payload])
        ->assertCreated()->assertJsonPath('data.release_eligibility.is_eligible', false)->json('data.id');

    $this->withHeader('Idempotency-Key', 'parcels-unpaid')->postJson("/api/v1/store-owner/claim-verifications/{$id}/complete")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'COURIER_SETTLEMENT_REQUIRED');
    expect($parcel->fresh()->status)->toBe(ParcelStatus::Received);

    [, $owner, $bookingId, [$parcelId]] = parcelsActive('twice');
    parcelsReceive($owner, $bookingId, $parcelId, 'twice-receive')->assertOk();
    $shopper = Booking::findOrFail($bookingId)->shopper->user;
    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")->assertOk()->json('data.qr_payload');
    $verification = $this->withToken(bookingActor($owner))->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $qr])->assertCreated()->json('data.id');
    $this->withHeader('Idempotency-Key', 'twice-1')->postJson("/api/v1/store-owner/claim-verifications/{$verification}/complete")->assertOk();
    $this->withHeader('Idempotency-Key', 'twice-2')->postJson("/api/v1/store-owner/claim-verifications/{$verification}/complete")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CLAIM_VERIFICATION_INVALID');
});

// history: one earnings rule for a booking and for the total, across the COD paths that change the fee
it('counts an adjusted fee, a fee kept after a paid refusal, and a reimbursed Deferred-COD fee', function (): void {
    $store = Store::factory()->create();
    $booking = parcelsCompleted($store, '75.00', [
        ['status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => '100.00', 'cod_conversion_fee' => '2.00', 'claimed_at' => now()],
        ['status' => ParcelStatus::Expired, 'is_cod' => true, 'cod_amount' => '50.00', 'cod_conversion_fee' => '1.00', 'expired_at' => now()],
        ['status' => ParcelStatus::Claimed, 'claimed_at' => now()],
    ], '2026-09-20 06:35:00', '2026-09-18 08:00:00');
    [$adjusted, $refused, $deferred] = $booking->parcels()->orderBy('position')->get()->all();
    $adjustment = PaymentAdjustment::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $adjusted->id, 'status' => AdjustmentStatus::Resolved,
        'revised_cod_amount' => '500.00', 'revised_conversion_fee' => '10.00',
    ]);
    CourierSettlement::query()->create([
        'parcel_id' => $adjusted->id, 'status' => CourierSettlementStatus::Paid, 'funding_source' => 'prefunded_digital',
        'expected_cod_amount' => '100.00', 'actual_cod_amount' => '500.00', 'currency' => 'PHP',
        'approved_adjustment_id' => $adjustment->id, 'paid_at' => now(),
    ]);
    // Paid, then refused: the conversion fee is kept.
    CourierSettlement::query()->create([
        'parcel_id' => $refused->id, 'status' => CourierSettlementStatus::Refused, 'funding_source' => 'prefunded_digital',
        'expected_cod_amount' => '50.00', 'actual_cod_amount' => '50.00', 'currency' => 'PHP', 'paid_at' => now(), 'refused_at' => now(),
    ]);
    DeferredCodRecord::query()->create([
        'parcel_id' => $deferred->id, 'cod_amount' => '200.00', 'max_coverage' => '500.00', 'currency' => 'PHP',
        'conversion_enabled_snapshot' => true, 'conversion_rate_snapshot' => '2.00', 'digital_conversion_fee' => '4.00',
        'digital_reimbursement_total' => '204.00', 'status' => DeferredCodStatus::Reimbursed,
        'requested_at' => now(), 'accepted_at' => now(), 'reimbursed_at' => now(),
    ]);
    $token = bookingActor($store->owner->user);

    // 75 + 10 (adjusted) + 1 (kept after a paid refusal) + 4 (Deferred reimbursement) = 90.
    $this->withToken($token)->getJson('/api/v1/store-owner/earnings')->assertOk()
        ->assertJsonPath('data.cod_conversion_fee_total', '15.00')->assertJsonPath('data.total', '90.00');
    $this->getJson('/api/v1/store-owner/transactions?status=completed')->assertOk()
        ->assertJsonPath('data.0.earned.total', '90.00');
});

it('shows no earnings for a completed booking whose payment was never confirmed', function (): void {
    $store = Store::factory()->create();
    $booking = parcelsCompleted($store, '25.00', [['status' => ParcelStatus::Claimed]], '2026-09-21 02:00:00', '2026-09-10 08:00:00');
    $booking->update(['payment_status' => PaymentStatus::Pending]);

    $this->withToken(bookingActor($store->owner->user))->getJson("/api/v1/store-owner/bookings/{$booking->id}")
        ->assertOk()->assertJsonMissingPath('data.earned');
    $this->getJson('/api/v1/store-owner/earnings')->assertOk()->assertJsonPath('data.total', '0.00');
});

it('refuses a reused issue key with a different report, a shopper, and an issue on a booking that is not active', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('issue-edge');
    $url = "/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/issues";
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'issue-edge-key')
        ->postJson($url, ['type' => 'damaged', 'details' => 'Crushed corner.'])->assertCreated();
    $this->postJson($url, ['type' => 'damaged', 'details' => 'Something else entirely.'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');
    $this->withoutHeader('Idempotency-Key')->postJson($url, ['type' => 'damaged', 'details' => 'No key.'])
        ->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');

    $shopper = Booking::findOrFail($bookingId)->shopper->user;
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'issue-edge-shopper')
        ->postJson($url, ['type' => 'damaged', 'details' => 'Not mine to report.'])->assertForbidden();

    Booking::query()->whereKey($bookingId)->update(['status' => BookingStatus::PaymentRequired]);
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'issue-edge-inactive')
        ->postJson($url, ['type' => 'damaged', 'details' => 'Too early.'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION');
    expect(ParcelIssue::query()->count())->toBe(1);
});

it('validates the admin issue filters and has no evidence to stream for a report without one', function (): void {
    [, $owner, $bookingId, [$parcelId]] = parcelsActive('issue-admin-edge');
    $id = $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'issue-admin-edge')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/issues", ['type' => 'other', 'details' => 'Courier left early.'])
        ->assertCreated()->json('data.id');

    $this->withToken(adminToken(administrator()));
    $this->getJson('/api/v1/admin/parcel-issues?type=lost')->assertUnprocessable()->assertJsonValidationErrors('type');
    $this->get("/api/v1/admin/parcel-issues/{$id}/evidence")->assertNotFound();
});
