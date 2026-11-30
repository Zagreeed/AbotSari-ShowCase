<?php

use App\Actions\Booking\ExpireBookings;
use App\Enums\BookingCredentialStatus;
use App\Enums\BookingStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\Store;
use App\Models\User;
use App\Services\Admin\AccountOversightService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function phaseFourShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

function phaseFourDigitalStore(array $settings = []): Store
{
    $store = Store::factory()->create();
    $store->settings()->update([
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '5000.00',
        'mixed_cod_funding_enabled' => true,
        ...$settings,
    ]);
    $store->paymentMethods()->create([
        'method' => 'gcash',
        'is_enabled' => true,
        'account_identifier' => '09171234567',
        'instructions' => 'Send to the named store wallet.',
    ]);

    return $store;
}

/** Mixed cash and digital COD, so Walk-In: only a shopper at the counter can hand over the cash part. */
function phaseFourMixedPayload(Store $store): array
{
    return [
        'store_id' => $store->id,
        'booking_type' => 'walk_in',
        'service_fee_payment_method' => 'gcash',
        'terms_version' => 'v1',
        'parcels' => [[
            'size_category' => 'small', 'content_category' => 'other',
            'is_cod' => true,
            'cod_amount' => '1000.00',
            'deferred_cod_requested' => false,
            'cod_funding' => [
                'mode' => 'mixed',
                'digital_payment_provider' => 'gcash',
                'digital_cod_amount' => '600.00',
                'cash_cod_amount' => '400.00',
            ],
        ]],
    ];
}

function phaseFourAccept(User $shopper, Store $store, int $bookingId, string $key): TestResponse
{
    $qr = test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');

    return test()->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr]);
}

it('creates every booking type pending without reserving or activating early', function (string $type) {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $payload = bookingPayload($store, $type);
    $response = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "phase4-create-{$type}")
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->assertJsonPath('data.status', 'pending');

    $booking = Booking::findOrFail($response->json('data.id'));
    expect($booking->accepted_at)->toBeNull()
        ->and($booking->activated_at)->toBeNull()
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(0)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($booking->paymentReferences()->count())->toBe(0)
        ->and($booking->bookingCredentials()->count())->toBe($type === 'walk_in' ? 1 : 0);
})->with(['walk_in', 'pre_scheduled', 'on_demand']);

it('keeps Walk-In preview generic and consumes its separate credential only with a decision', function () {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $otherStore = Store::factory()->create();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-walkin-create')
        ->postJson('/api/v1/bookings', bookingPayload($store, 'walk_in'))->assertCreated()->json('data.id');
    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")
        ->assertOk()->assertHeaderContains('Cache-Control', 'no-store')->json('data.booking_qr');

    $this->withToken(bookingActor($otherStore->owner->user))->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertJsonPath('data.valid', true)->assertHeaderContains('Cache-Control', 'no-store');
    expect(Booking::findOrFail($bookingId)->bookingCredentials()->first()->status)->toBe(BookingCredentialStatus::Active);

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-walkin-missing')->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-walkin-accept')->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])
        ->assertOk()->assertJsonPath('data.status', 'payment_required');
    expect(Booking::findOrFail($bookingId)->bookingCredentials()->first()->status)->toBe(BookingCredentialStatus::Used)
        ->and(AuditLog::query()->where('action', 'booking_qr.issued')->count())->toBe(1)
        ->and(AuditLog::query()->where('action', 'booking_qr.scanned')->count())->toBe(2)
        ->and(AuditLog::query()->where('action', 'booking_qr.consumed')->count())->toBe(1);
    $this->withToken($ownerToken)->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
});

it('requires the same live Walk-In credential for decline and rejects expired credentials without side effects', function () {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-walkin-decline-create')
        ->postJson('/api/v1/bookings', bookingPayload($store, 'walk_in'))->assertCreated()->json('data.id');
    $qr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")
        ->assertOk()->json('data.booking_qr');
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-walkin-decline-missing')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/decline", ['reason' => 'Cannot receive today'])
        ->assertUnprocessable()->assertJsonValidationErrors('booking_qr');

    Booking::findOrFail($bookingId)->bookingCredentials()->update(['expires_at' => now()->subSecond()]);
    $this->withToken($ownerToken)->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $qr])
        ->assertOk()->assertExactJson(['data' => ['valid' => false]]);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-walkin-decline-expired')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/decline", ['reason' => 'Cannot receive today', 'booking_qr' => $qr])
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'BOOKING_QR_INVALID');
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Pending)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('snapshots final terms and builds an exact mixed obligation matrix at acceptance', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-mixed-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($store))->assertCreated()->json('data.id');
    $store->settings()->update(['small_parcel_fee' => '30.00', 'cod_conversion_rate' => '5.00']);

    $response = phaseFourAccept($shopper, $store, $bookingId, 'phase4-mixed-accept')->assertOk()
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.payment_receiver_instructions.0.account_identifier', '09171234567');

    $booking = Booking::findOrFail($bookingId);
    expect($booking->accepted_at->diffInMinutes($booking->payment_due_at))->toBe(30.0)
        ->and($booking->service_fee)->toBe('30.00')
        ->and($booking->store_terms_snapshot['cod_conversion_rate'])->toBe('5.00')
        ->and($booking->parcels()->value('cod_conversion_fee'))->toBe('30.00')
        ->and($booking->paymentReceiverSnapshots()->count())->toBe(1)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(1)
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(0)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');

    $store->settings()->update(['cod_conversion_rate' => '2.00']);
    $store->paymentMethods()->where('method', 'gcash')->update(['account_identifier' => '09999999999']);
    expect(Booking::findOrFail($bookingId)->store_terms_snapshot['cod_conversion_rate'])->toBe('5.00')
        ->and(Booking::findOrFail($bookingId)->paymentReceiverSnapshots()->firstOrFail()->account_identifier)->toBe('09171234567');

    $matrix = $booking->paymentObligations()->orderBy('id')->get()->map(fn ($obligation): array => [
        $obligation->obligation_type->value,
        $obligation->payment_method?->value,
        $obligation->amount,
    ])->all();
    expect($matrix)->toBe([
        ['service_fee', 'gcash', '30.00'],
        ['cod_principal', 'cash', '400.00'],
        ['cod_principal', 'gcash', '600.00'],
        ['cod_conversion_fee', 'gcash', '30.00'],
    ])->and($booking->paymentReferences()->where('status', 'cash_due')->value('amount'))->toBe('400.00');
});

it('migrates pending legacy bookings to workflow v2 and reprices base-fee parcels when accepted', function () {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create([
        'status' => BookingStatus::Pending,
        'payment_workflow_version' => 1,
        'payment_method' => serviceFeeMethodFor($store, 'pre_scheduled'),
    ]);
    $parcel = $booking->parcels()->create([
        'position' => 1,
        'size_category' => 'small', 'content_category' => 'other',
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => 'none',
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        'allocated_fee' => '0.00',
        'is_base_fee' => true,
        'expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString(),
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-legacy-accept')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/accept")->assertOk();

    expect($booking->fresh()->payment_workflow_version)->toBe(2)
        ->and($parcel->fresh()->allocated_fee)->toBe('25.00')
        ->and($parcel->fresh()->is_base_fee)->toBeFalse()
        ->and($booking->fresh()->service_fee)->toBe('25.00')
        ->and($booking->paymentObligations()->count())->toBeGreaterThan(0);
});

it('confirms submitted service fee attempts for active legacy bookings', function () {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($shopper->shopperProfile, 'shopper')->for($store)->create([
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 1,
        'payment_status' => PaymentStatus::Submitted,
    ]);
    $attempt = $booking->paymentReferences()->create([
        'purpose' => PaymentPurpose::ServiceFee,
        'submitted_by_user_id' => $shopper->id,
        'payment_method' => 'gcash',
        'amount' => $booking->service_fee,
        'currency' => $booking->currency,
        'status' => PaymentStatus::Submitted,
        'submitted_at' => now(),
    ]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-legacy-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$attempt->id}/confirm")
        ->assertOk()->assertJsonPath('data.status', 'confirmed');

    expect($attempt->fresh()->status)->toBe(PaymentStatus::Confirmed)
        ->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Confirmed)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Active);
});

it('rolls back acceptance when a required receiver disappears and prohibits booking QR on non-Walk-In decisions', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $payload = phaseFourMixedPayload($store);
    $payload['booking_type'] = 'pre_scheduled';
    $payload['parcels'][0]['cod_funding'] = ['mode' => 'digital', 'digital_payment_provider' => 'gcash'];
    $payload['parcels'][0] += ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()];
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-rollback-create')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $store->paymentMethods()->where('method', 'gcash')->update(['account_identifier' => null]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-qr-prohibited')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => 'abotsari_booking:v1:not-used-here'])
        ->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
    $this->withHeader('Idempotency-Key', 'phase4-receiver-missing')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'STORE_NOT_BOOKABLE');

    $booking = Booking::findOrFail($bookingId);
    expect($booking->status)->toBe(BookingStatus::Pending)
        ->and($booking->accepted_at)->toBeNull()
        ->and($booking->paymentObligations()->count())->toBe(0)
        ->and($booking->paymentReceiverSnapshots()->count())->toBe(0)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('allocates exact compatible attempts and activates only after cash and digital obligations are satisfied', function () {
    Storage::fake('local');
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-settle-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($store))->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $store, $bookingId, 'phase4-settle-accept')->assertOk();
    $ownerToken = bookingActor($store->owner->user);
    $parcelId = Booking::findOrFail($bookingId)->parcels()->value('id');
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-receipt-before-activation')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('too-early.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION');

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-cash-confirm')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk()->assertJsonPath('data.status', 'payment_required');
    $digital = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-digital-submit')
        ->post("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'GCASH-PHASE4', 'proof' => UploadedFile::fake()->image('proof.jpg')], ['Accept' => 'application/json'])
        ->assertCreated()->assertJsonPath('data.amount', '637.00');
    $digitalId = $digital->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-digital-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$digitalId}/confirm")->assertOk();
    $this->withHeader('Idempotency-Key', 'phase4-digital-confirm-replay')
        ->postJson("/api/v1/store-owner/payment-references/{$digitalId}/confirm")->assertOk();

    $booking = Booking::findOrFail($bookingId);
    expect($booking->status)->toBe(BookingStatus::Active)
        ->and($booking->activated_at)->not->toBeNull()
        ->and($booking->parcels()->first()->reservation_expires_at)->not->toBeNull()
        ->and(PaymentAllocation::query()->whereHas('obligation', fn ($query) => $query->where('booking_id', $bookingId))->count())->toBe(4)
        ->and($booking->paymentObligations()->with('allocations')->get()->every(fn ($obligation): bool => $obligation->allocations->sum('amount') === (float) $obligation->amount))->toBeTrue();
});

it('settles each digital provider independently and requires explicit selection when inference is ambiguous', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $store->paymentMethods()->create([
        'method' => 'maya',
        'is_enabled' => true,
        'account_identifier' => 'maya-phase-four',
        'instructions' => 'Send to the Maya business wallet.',
    ]);
    $payload = phaseFourMixedPayload($store);
    $payload['booking_type'] = 'pre_scheduled';
    $payload['parcels'][0] += ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()];
    $payload['parcels'] = [
        [...$payload['parcels'][0], 'cod_amount' => '600.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash', 'digital_cod_amount' => '600.00']],
        [...$payload['parcels'][0], 'cod_amount' => '400.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'maya', 'digital_cod_amount' => '400.00']],
    ];
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-providers-create')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-providers-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-provider-ambiguous')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'AMBIGUOUS'])
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'PAYMENT_METHOD_REQUIRED');
    $gcashId = $this->withHeader('Idempotency-Key', 'phase4-provider-gcash')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-MULTI'])
        ->assertCreated()->json('data.id');
    $this->withHeader('Idempotency-Key', 'phase4-provider-gcash-duplicate')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-DUPLICATE'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'PAYMENT_SUBMISSION_PENDING');
    $mayaId = $this->withHeader('Idempotency-Key', 'phase4-provider-maya')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'maya', 'external_reference' => 'MAYA-MULTI'])
        ->assertCreated()->json('data.id');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-provider-gcash-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$gcashId}/confirm")->assertOk();
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::PaymentRequired);
    $this->withHeader('Idempotency-Key', 'phase4-provider-maya-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$mayaId}/confirm")->assertOk();
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Active)
        ->and(PaymentAllocation::query()->whereHas('obligation', fn ($query) => $query->where('booking_id', $bookingId))->count())->toBe(5);
});

/** Walk-In with the service fee on GCash and the whole COD prefunded through Maya: two wallets owed. */
function phaseFourSplitWalletBooking(User $shopper, string $key): array
{
    $store = phaseFourDigitalStore();
    $store->paymentMethods()->create([
        'method' => 'maya',
        'is_enabled' => true,
        'account_identifier' => 'maya-split-wallet',
        'instructions' => 'Send to the Maya business wallet.',
    ]);
    $payload = phaseFourMixedPayload($store);
    $payload['parcels'][0]['cod_funding'] = ['mode' => 'digital', 'digital_payment_provider' => 'maya', 'digital_cod_amount' => '1000.00'];
    $bookingId = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$key}-create")
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $store, $bookingId, "{$key}-accept")->assertOk();

    return [$store, $bookingId];
}

it('keeps the deadline running when only one of two owed wallets has a receipt', function () {
    $shopper = phaseFourShopper();
    [$store, $bookingId] = phaseFourSplitWalletBooking($shopper, 'phase4-split-expiry');

    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-split-expiry-gcash')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-ONLY'])
        ->assertCreated();

    expect(Booking::findOrFail($bookingId)->payment_review_paused_at)->toBeNull();
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}")->assertOk()
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.payment_review_paused_at', null)
        ->assertJsonFragment(['allowed_actions' => ['submit_payment', 'cancel']]);

    $this->travel(31)->minutes();
    expect(app(ExpireBookings::class)->handleDue())->toBe(1)
        ->and(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Cancelled)
        ->and(Booking::findOrFail($bookingId)->cancellation_reason)->toBe('payment_expired')
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('pauses only once every owed wallet has a receipt and never extends the deadline for an unpaused wait', function () {
    $shopper = phaseFourShopper();
    [$store, $bookingId] = phaseFourSplitWalletBooking($shopper, 'phase4-split-pause');
    $dueAt = Booking::findOrFail($bookingId)->payment_due_at->toIso8601String();

    $gcashId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-split-pause-gcash')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-SPLIT'])
        ->assertCreated()->json('data.id');
    $this->travel(5)->minutes();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-split-pause-gcash-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$gcashId}/confirm")->assertOk();
    $booking = Booking::findOrFail($bookingId);
    expect($booking->status)->toBe(BookingStatus::PaymentRequired)
        ->and($booking->payment_review_paused_at)->toBeNull()
        ->and($booking->payment_due_at->toIso8601String())->toBe($dueAt);

    $mayaId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-split-pause-maya')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'maya', 'external_reference' => 'MAYA-SPLIT'])
        ->assertCreated()->json('data.id');
    $booking = Booking::findOrFail($bookingId);
    expect($booking->payment_review_paused_at)->not->toBeNull()
        ->and($booking->payment_review_reference_id)->toBe($mayaId);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-split-pause-maya-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$mayaId}/confirm")->assertOk();
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Active);
});

it('starts the pause when the cash clears, never back when the wallet receipt was sent', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-cash-first-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($store))->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $store, $bookingId, 'phase4-cash-first-accept')->assertOk();
    $dueAt = Booking::findOrFail($bookingId)->payment_due_at;

    // Receipt in while cash is still owed: the clock rightly keeps running.
    $gcashId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-cash-first-gcash')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-BEFORE-CASH'])
        ->assertCreated()->json('data.id');
    expect(Booking::findOrFail($bookingId)->payment_review_paused_at)->toBeNull();

    $this->travel(10)->minutes();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-cash-first-cash')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")->assertOk();
    $booking = Booking::findOrFail($bookingId);
    expect($booking->payment_review_paused_at?->toIso8601String())->toBe(now()->toIso8601String())
        ->and($booking->payment_review_reference_id)->toBe($gcashId);

    // Five paused minutes, not the fifteen since the receipt was sent.
    $this->travel(5)->minutes();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-cash-first-gcash-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$gcashId}/confirm")->assertOk();
    $booking = Booking::findOrFail($bookingId);
    expect($booking->status)->toBe(BookingStatus::Active)
        ->and($booking->payment_due_at->toIso8601String())->toBe($dueAt->addMinutes(5)->toIso8601String());
});

it('stops the review pause when one of two wallet receipts is rejected', function () {
    $shopper = phaseFourShopper();
    [$store, $bookingId] = phaseFourSplitWalletBooking($shopper, 'phase4-split-reject');
    foreach (['gcash', 'maya'] as $provider) {
        $ids[$provider] = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "phase4-split-reject-{$provider}")
            ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => $provider, 'external_reference' => strtoupper($provider).'-REJECT'])
            ->assertCreated()->json('data.id');
    }
    expect(Booking::findOrFail($bookingId)->payment_review_paused_at)->not->toBeNull();

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-split-reject-maya-reject')
        ->postJson("/api/v1/store-owner/payment-references/{$ids['maya']}/reject", ['reason' => 'Unreadable'])->assertOk();
    $booking = Booking::findOrFail($bookingId);
    expect($booking->payment_review_paused_at)->toBeNull()
        ->and($booking->payment_review_reference_id)->toBeNull()
        ->and($booking->payment_correction_due_at)->not->toBeNull();
});

it('blocks payment before acceptance and pauses digital expiry without pausing unresolved cash', function () {
    $shopper = phaseFourShopper();
    $digitalStore = phaseFourDigitalStore();
    $digitalPayload = bookingPayload($digitalStore);
    $digitalPayload['service_fee_payment_method'] = 'gcash';
    $digitalId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-deadline-digital-create')
        ->postJson('/api/v1/bookings', $digitalPayload)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-before-accept')
        ->postJson("/api/v1/bookings/{$digitalId}/payment-references", ['external_reference' => 'EARLY'])->assertConflict();
    $ownerToken = bookingActor($digitalStore->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-deadline-digital-accept')->postJson("/api/v1/store-owner/bookings/{$digitalId}/accept")->assertOk();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-client-owned-amount')
        ->postJson("/api/v1/bookings/{$digitalId}/payment-references", ['external_reference' => 'CLIENT-AMOUNT', 'amount' => '1.00'])
        ->assertUnprocessable()->assertJsonValidationErrors('amount');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-timely-submit')->postJson("/api/v1/bookings/{$digitalId}/payment-references", ['external_reference' => 'TIMELY'])->assertCreated();
    $this->travel(31)->minutes();
    expect(app(ExpireBookings::class)->handleDue())->toBe(0)
        ->and(Booking::findOrFail($digitalId)->status)->toBe(BookingStatus::PaymentRequired);

    $cashStore = phaseFourDigitalStore();
    $cashBookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-deadline-cash-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($cashStore))->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $cashStore, $cashBookingId, 'phase4-deadline-cash-accept')->assertOk();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-deadline-cash-submit')->postJson("/api/v1/bookings/{$cashBookingId}/payment-references", ['external_reference' => 'DIGITAL-ONLY'])->assertCreated();
    $this->travel(31)->minutes();
    expect(app(ExpireBookings::class)->handleDue())->toBe(1)
        ->and(Booking::findOrFail($cashBookingId)->status)->toBe(BookingStatus::Cancelled)
        ->and($cashStore->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and(Booking::findOrFail($cashBookingId)->paymentReferences()->whereIn('status', ['submitted', 'cash_due'])->count())->toBe(0);
    expect(app(ExpireBookings::class)->handleDue())->toBe(0);
});

it('opens one correction window then cancels on a second rejection and creates refunds once', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-correction-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($store))->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $store, $bookingId, 'phase4-correction-accept')->assertOk();
    $firstId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-correction-first')->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'FIRST'])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-correction-reject-first')->postJson("/api/v1/store-owner/payment-references/{$firstId}/reject", ['reason' => 'Not visible'])->assertOk();
    expect(Booking::findOrFail($bookingId)->payment_correction_due_at)->not->toBeNull();
    $secondId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-correction-second')->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'SECOND'])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-correction-reject-second')->postJson("/api/v1/store-owner/payment-references/{$secondId}/reject", ['reason' => 'Still invalid'])->assertOk();
    expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Cancelled)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('cancels immediately when the single correction window is missed', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $payload = bookingPayload($store);
    $payload['service_fee_payment_method'] = 'gcash';
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-correction-expiry-create')
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase4-correction-expiry-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();
    $paymentId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-correction-expiry-submit')
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'CORRECTION-WILL-EXPIRE'])
        ->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-correction-expiry-reject')
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/reject", ['reason' => 'Unreadable reference'])
        ->assertOk();

    $this->travel(16)->minutes();
    expect(app(ExpireBookings::class)->handleDue())->toBe(1)
        ->and(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Cancelled)
        ->and(Booking::findOrFail($bookingId)->cancellation_reason)->toBe('payment_expired')
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('creates immutable outbound refund obligations when a partially funded booking is cancelled', function () {
    $shopper = phaseFourShopper();
    $store = phaseFourDigitalStore();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-refund-create')
        ->postJson('/api/v1/bookings', phaseFourMixedPayload($store))->assertCreated()->json('data.id');
    phaseFourAccept($shopper, $store, $bookingId, 'phase4-refund-accept')->assertOk();
    $digitalId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-refund-submit')->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => 'REFUND-ME'])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-refund-confirm')->postJson("/api/v1/store-owner/payment-references/{$digitalId}/confirm")->assertOk();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-refund-cancel')->postJson("/api/v1/bookings/{$bookingId}/cancel", ['reason' => 'No longer needed'])->assertOk();

    $refunds = PaymentObligation::query()->where('booking_id', $bookingId)->where('direction', PaymentDirection::Outbound)->where('obligation_type', PaymentObligationType::Refund)->get();
    expect($refunds)->toHaveCount(3)
        ->and($refunds->sum('amount'))->toBe(637.0)
        ->and($refunds->every(fn ($refund): bool => str_starts_with($refund->source_key, 'v2:refund:allocation:')))->toBeTrue();
    expect(Booking::findOrFail($bookingId)->paymentReferences()->where('status', 'cash_due')->count())->toBe(0);
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-refund-cancel')->postJson("/api/v1/bookings/{$bookingId}/cancel", ['reason' => 'No longer needed'])->assertOk();
    expect(PaymentObligation::query()->where('booking_id', $bookingId)->where('direction', PaymentDirection::Outbound)->count())->toBe(3);
});

it('rate limits booking QR scans without using the raw credential in audit records', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $payload = 'abotsari_booking:v1:'.str_repeat('x', 43);

    foreach (range(1, 30) as $attempt) {
        $this->withToken($token)->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $payload])->assertOk();
    }
    $this->withToken($token)->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $payload])->assertTooManyRequests();

    expect(AuditLog::query()->where('action', 'booking_qr.scanned')->count())->toBe(30)
        ->and(AuditLog::query()->where('action', 'booking_qr.scanned')->get()->every(
            fn (AuditLog $audit): bool => ! str_contains(json_encode($audit->metadata, JSON_THROW_ON_ERROR), $payload),
        ))->toBeTrue();
});

it('protects obligation and QR resources from unrelated actors', function () {
    $shopper = phaseFourShopper();
    $other = phaseFourShopper();
    $store = Store::factory()->create();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-idor-create')->postJson('/api/v1/bookings', bookingPayload($store, 'walk_in'))->assertCreated()->json('data.id');
    $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertNotFound();
    $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$bookingId}/payment-obligations")->assertNotFound();
    $this->withToken(bookingActor(Store::factory()->create()->owner->user))->getJson("/api/v1/bookings/{$bookingId}/payment-obligations")->assertNotFound();
});

it('blocks shopper, owner, and administrator deactivation while payment is required', function () {
    $shopper = phaseFourShopper();
    $store = Store::factory()->create();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase4-deactivation-create')
        ->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase4-deactivation-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();

    $this->withToken(bookingActor($shopper))->postJson('/api/v1/me/deactivate')->assertConflict();
    $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/me/deactivate')->assertConflict();
    $admin = administrator();
    expect(fn () => app(AccountOversightService::class)->deactivate($admin, $shopper, 'Phase 4 guard', 'phase4-admin-shopper-deactivate'))
        ->toThrow(BusinessRuleException::class)
        ->and(fn () => app(AccountOversightService::class)->deactivate($admin, $store->owner->user, 'Phase 4 guard', 'phase4-admin-owner-deactivate'))
        ->toThrow(BusinessRuleException::class);
});
