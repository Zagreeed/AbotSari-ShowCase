<?php

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\BookingStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\ConfirmedPaymentReferenceClaim;
use App\Models\PaymentAdjustment;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\Store;
use App\Models\User;
use App\Support\Money;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function phaseFiveShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return $shopper;
}

function phaseFiveDigitalStore(): Store
{
    $store = Store::factory()->create();
    $store->paymentMethods()->create([
        'method' => PaymentMethod::Gcash,
        'is_enabled' => true,
        'account_identifier' => '09175550123',
        'instructions' => 'Send to the store wallet.',
    ]);

    return $store;
}

/** @return array{booking: Booking, shopper: User, store: Store} */
function phaseFiveActiveCodBooking($test): array
{
    $store = phaseFiveDigitalStore();
    $store->settings()->update([
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '5000.00',
    ]);
    $shopper = phaseFiveShopper();
    $payload = [
        'store_id' => $store->id,
        'booking_type' => 'pre_scheduled',
        'service_fee_payment_method' => 'gcash',
        'terms_version' => 'v1',
        'parcels' => [[
            'size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '100.00',
            'deferred_cod_requested' => false, 'expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString(),
            'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash'],
        ]],
    ];
    $bookingId = $test->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $test->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();
    $paymentId = $test->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['external_reference' => fake()->uuid()])->assertCreated()->json('data.id');
    $test->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/confirm")->assertOk();

    return ['booking' => Booking::findOrFail($bookingId), 'shopper' => $shopper, 'store' => $store];
}

/** @return array{booking: Booking, shopper: User, store: Store} */
function phaseFiveAcceptedDigitalBooking($test, ?Store $store = null): array
{
    $shopper = phaseFiveShopper();
    $store ??= phaseFiveDigitalStore();
    $payload = bookingPayload($store);
    $payload['service_fee_payment_method'] = 'gcash';
    $bookingId = $test->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $test->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', fake()->uuid())
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")->assertOk();

    return ['booking' => Booking::findOrFail($bookingId), 'shopper' => $shopper, 'store' => $store];
}

it('confirms an underpayment from immutable intents and resolves its adjustment after the shortfall is paid', function () {
    ['booking' => $booking, 'shopper' => $shopper, 'store' => $store] = phaseFiveAcceptedDigitalBooking($this);
    $obligation = $booking->paymentObligations()->where('payment_method', PaymentMethod::Gcash)->firstOrFail();
    $expected = Money::toCents((string) $obligation->amount);
    $firstAmount = Money::formatCents($expected - 100);
    $firstId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-under-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", [
            'external_reference' => 'UNDER-ONE',
            'submitted_amount' => $firstAmount,
            'allocations' => [['payment_obligation_id' => $obligation->id, 'amount' => $firstAmount]],
        ])->assertCreated()->assertJsonPath('data.variance_classification', 'underpayment')->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-under-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$firstId}/confirm")->assertOk();

    expect(Booking::findOrFail($booking->id)->status)->toBe(BookingStatus::PaymentRequired)
        ->and(PaymentAdjustment::query()->where('payment_reference_id', $firstId)->value('adjustment_type'))->toBe(AdjustmentType::Underpayment)
        ->and(PaymentAdjustment::query()->where('payment_reference_id', $firstId)->value('status'))->toBe(AdjustmentStatus::Proposed);

    $adjustment = PaymentAdjustment::query()->where('payment_reference_id', $firstId)->firstOrFail();
    $disputeId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-under-dispute')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-disputes", [
            'affected_transition' => 'activation', 'summary' => 'The shortfall consequence should remain after review.',
            'payment_adjustment_id' => $adjustment->id,
        ])->assertCreated()->json('data.id');
    $administrator = administrator();
    $this->withToken(adminToken($administrator))->withHeader('Idempotency-Key', 'phase5-under-resolve')
        ->postJson("/api/v1/admin/payment-disputes/{$disputeId}/resolve", [
            'disposition' => 'resolve_only', 'resolution_notes' => 'Retain the valid shortfall and allow payment to continue.',
        ])->assertOk();
    expect($adjustment->fresh()->status)->toBe(AdjustmentStatus::Proposed);

    $secondId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-shortfall-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", ['external_reference' => 'UNDER-TWO'])
        ->assertCreated()->assertJsonPath('data.amount', '1.00')->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-shortfall-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$secondId}/confirm")->assertOk();

    expect(Booking::findOrFail($booking->id)->status)->toBe(BookingStatus::Active)
        ->and(PaymentAdjustment::query()->where('payment_reference_id', $firstId)->value('status'))->toBe(AdjustmentStatus::Resolved);
});

it('blocks activation for an overpayment until its outbound refund is fully settled', function () {
    ['booking' => $booking, 'shopper' => $shopper, 'store' => $store] = phaseFiveAcceptedDigitalBooking($this);
    $obligation = $booking->paymentObligations()->where('payment_method', PaymentMethod::Gcash)->firstOrFail();
    $expected = Money::toCents((string) $obligation->amount);
    $submitted = Money::formatCents($expected + 1000);
    $paymentId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-over-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", [
            'external_reference' => 'OVERPAY',
            'submitted_amount' => $submitted,
            'allocations' => [['payment_obligation_id' => $obligation->id, 'amount' => $obligation->amount]],
        ])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-over-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/confirm")->assertOk();

    $refund = PaymentObligation::query()->where('booking_id', $booking->id)->where('direction', PaymentDirection::Outbound)->firstOrFail();
    expect($refund->amount)->toBe('10.00')->and(Booking::findOrFail($booking->id)->status)->toBe(BookingStatus::PaymentRequired);

    $payload = fn (string $amount, int $obligationId): array => [
        'payment_method' => 'cash',
        'allocations' => [['payment_obligation_id' => $obligationId, 'amount' => $amount]],
    ];
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-refund-partial')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/refunds", $payload('4.00', $refund->id))->assertCreated();
    expect(Booking::findOrFail($booking->id)->status)->toBe(BookingStatus::PaymentRequired);
    $this->withHeader('Idempotency-Key', 'phase5-refund-final')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/refunds", $payload('6.00', $refund->id))->assertCreated();

    expect(Booking::findOrFail($booking->id)->status)->toBe(BookingStatus::Active)
        ->and((float) PaymentAllocation::query()->where('payment_obligation_id', $refund->id)->sum('amount'))->toBe(10.0);
});

it('rejects a canonical duplicate only after confirmation for the same store and provider', function () {
    $store = phaseFiveDigitalStore();
    $first = phaseFiveAcceptedDigitalBooking($this, $store);
    $second = phaseFiveAcceptedDigitalBooking($this, $store);

    // Both submitted before either is confirmed: only the confirmation can tell them apart.
    $firstId = $this->withToken(bookingActor($first['shopper']))->withHeader('Idempotency-Key', 'phase5-reference-first')
        ->postJson("/api/v1/bookings/{$first['booking']->id}/payment-references", ['external_reference' => '  AbC   123  '])->assertCreated()->json('data.id');
    $secondId = $this->withToken(bookingActor($second['shopper']))->withHeader('Idempotency-Key', 'phase5-reference-second')
        ->postJson("/api/v1/bookings/{$second['booking']->id}/payment-references", ['external_reference' => 'abc 123'])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-reference-first-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$firstId}/confirm")->assertOk();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-reference-second-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$secondId}/confirm")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'PAYMENT_REFERENCE_DUPLICATE');

    expect(ConfirmedPaymentReferenceClaim::query()->count())->toBe(1)
        ->and(Booking::findOrFail($second['booking']->id)->paymentReferences()->findOrFail($secondId)->status)->toBe(PaymentStatus::Submitted);
});

it('refuses at submission a reference this store already confirmed for the provider', function () {
    $store = phaseFiveDigitalStore();
    $first = phaseFiveAcceptedDigitalBooking($this, $store);
    $second = phaseFiveAcceptedDigitalBooking($this, $store);

    $firstId = $this->withToken(bookingActor($first['shopper']))->withHeader('Idempotency-Key', 'phase5-used-first')
        ->postJson("/api/v1/bookings/{$first['booking']->id}/payment-references", ['external_reference' => '09218649999'])->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-used-first-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$firstId}/confirm")->assertOk();

    // The shopper hears it now, before the owner is ever asked to confirm something they cannot.
    $this->withToken(bookingActor($second['shopper']))->withHeader('Idempotency-Key', 'phase5-used-second')
        ->postJson("/api/v1/bookings/{$second['booking']->id}/payment-references", ['external_reference' => ' 09218649999 '])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'PAYMENT_REFERENCE_DUPLICATE');

    expect($second['booking']->paymentReferences()->count())->toBe(0);

    // A reference the store has not confirmed is still accepted.
    $this->withToken(bookingActor($second['shopper']))->withHeader('Idempotency-Key', 'phase5-used-fresh')
        ->postJson("/api/v1/bookings/{$second['booking']->id}/payment-references", ['external_reference' => '1029384756123'])
        ->assertCreated();
});

it('supports partial cash confirmation and exact fallback for the remaining amount', function () {
    $shopper = phaseFiveShopper();
    $store = Store::factory()->create();
    $bookingId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-cash-create')
        ->postJson('/api/v1/bookings', bookingPayload($store, 'walk_in'))->assertCreated()->json('data.id');
    $qr = $this->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase5-cash-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $qr])->assertOk();
    $obligation = PaymentObligation::query()->where('booking_id', $bookingId)->where('payment_method', PaymentMethod::Cash)->firstOrFail();

    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'phase5-cash-partial')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations", [
            'submitted_amount' => '1.00',
            'allocations' => [['payment_obligation_id' => $obligation->id, 'amount' => '1.00']],
        ])->assertOk()->assertJsonPath('data.status', 'payment_required');
    $this->withHeader('Idempotency-Key', 'phase5-cash-final')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")
        ->assertOk()->assertJsonPath('data.status', 'active');
});

it('creates and settles only the positive actual-COD deltas before receipt can proceed', function () {
    ['booking' => $booking, 'shopper' => $shopper, 'store' => $store] = phaseFiveActiveCodBooking($this);
    $parcel = $booking->parcels()->firstOrFail();
    $adjustmentId = $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-cod-propose')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/adjustments", [
            'actual_cod_amount' => '120.00', 'revised_digital_cod_amount' => '120.00',
            'revised_cash_cod_amount' => '0.00', 'reason' => 'Courier amount changed at delivery.',
        ])->assertCreated()->assertJsonPath('data.revised_conversion_fee', '3.00')->json('data.id');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-cod-approve')
        ->postJson("/api/v1/bookings/{$booking->id}/adjustments/{$adjustmentId}/approve")->assertOk();
    $delta = PaymentObligation::query()->where('payment_adjustment_id', $adjustmentId)->where('direction', PaymentDirection::Inbound)->sum('amount');
    // 20.00 more principal, and 120.00 x 2% = 2.40 rounds up to a 3.00 fee: 1.00 more.
    expect((float) $delta)->toBe(21.0);

    $rejectedPaymentId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-cod-delta-submit-rejected')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", ['external_reference' => 'COD-DELTA'])
        ->assertCreated()->assertJsonPath('data.amount', '21.00')->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-cod-delta-reject')
        ->postJson("/api/v1/store-owner/payment-references/{$rejectedPaymentId}/reject", ['reason' => 'The transfer reference is incorrect.'])
        ->assertOk()->assertJsonPath('data.status', 'rejected');

    $paymentId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-cod-delta-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", ['external_reference' => 'COD-DELTA-CORRECTED'])
        ->assertCreated()->assertJsonPath('data.amount', '21.00')->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-cod-delta-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/confirm")->assertOk();

    expect(PaymentAdjustment::findOrFail($adjustmentId)->status)->toBe(AdjustmentStatus::Resolved)
        ->and($parcel->fresh()->cod_amount)->toBe('100.00');
});

it('keeps dispute evidence private and applies administrator adjustment disposition', function () {
    Storage::fake('local');
    ['booking' => $booking, 'shopper' => $shopper, 'store' => $store] = phaseFiveActiveCodBooking($this);
    $parcel = $booking->parcels()->firstOrFail();
    $adjustmentId = $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-dispute-adjustment')
        ->post("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/adjustments", [
            'actual_cod_amount' => '90.00', 'revised_digital_cod_amount' => '90.00',
            'revised_cash_cod_amount' => '0.00', 'reason' => 'Courier showed a lower collection amount.',
            'evidence' => UploadedFile::fake()->image('adjustment.jpg'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
    $adjustmentEvidenceId = PaymentAdjustment::findOrFail($adjustmentId)->evidence()->value('id');
    $this->withToken(bookingActor($shopper))
        ->get("/api/v1/bookings/{$booking->id}/adjustments/{$adjustmentId}/evidence/{$adjustmentEvidenceId}")
        ->assertOk()->assertHeaderContains('Cache-Control', 'no-store');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-dispute-adjustment-approve')
        ->postJson("/api/v1/bookings/{$booking->id}/adjustments/{$adjustmentId}/approve")->assertOk();
    $disputeId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-dispute-open')
        ->post("/api/v1/bookings/{$booking->id}/payment-disputes", [
            'affected_transition' => 'receipt', 'summary' => 'The changed courier amount needs administrator review.',
            'parcel_id' => $parcel->id, 'payment_adjustment_id' => $adjustmentId,
            'evidence' => UploadedFile::fake()->image('evidence.jpg'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
    $evidenceId = $booking->paymentDisputes()->findOrFail($disputeId)->evidence()->value('id');
    $this->withToken(bookingActor(phaseFiveShopper()))
        ->getJson("/api/v1/bookings/{$booking->id}/payment-disputes/{$disputeId}/evidence/{$evidenceId}")->assertNotFound();

    $administrator = administrator();
    $this->withToken(adminToken($administrator))->withHeader('Idempotency-Key', 'phase5-dispute-resolve')
        ->postJson("/api/v1/admin/payment-disputes/{$disputeId}/resolve", [
            'disposition' => 'cancel_adjustment', 'resolution_notes' => 'The proposal is cancelled; retain the acceptance-time snapshot.',
        ])->assertOk()->assertJsonPath('data.status', 'resolved');

    expect(PaymentAdjustment::findOrFail($adjustmentId)->status)->toBe(AdjustmentStatus::Cancelled)
        ->and(PaymentObligation::query()->where('payment_adjustment_id', $adjustmentId)->whereNull('voided_at')->exists())->toBeFalse();
});

it('activates a fully paid booking after its activation dispute is resolved', function () {
    ['booking' => $booking, 'shopper' => $shopper, 'store' => $store] = phaseFiveAcceptedDigitalBooking($this);
    $disputeId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-activation-dispute')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-disputes", [
            'affected_transition' => 'activation', 'summary' => 'Review this booking before activation.',
        ])->assertCreated()->json('data.id');
    $paymentId = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'phase5-activation-submit')
        ->postJson("/api/v1/bookings/{$booking->id}/payment-references", ['external_reference' => 'ACTIVATION-DISPUTE'])
        ->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'phase5-activation-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/confirm")->assertOk();
    expect($booking->fresh()->status)->toBe(BookingStatus::PaymentRequired);

    $administrator = administrator();
    $this->withToken(adminToken($administrator))->withHeader('Idempotency-Key', 'phase5-activation-resolve')
        ->postJson("/api/v1/admin/payment-disputes/{$disputeId}/resolve", [
            'disposition' => 'resolve_only', 'resolution_notes' => 'The activation hold is cleared.',
        ])->assertOk();

    expect($booking->fresh()->status)->toBe(BookingStatus::Active);
});
