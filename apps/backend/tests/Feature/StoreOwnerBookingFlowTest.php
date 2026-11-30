<?php

use App\Actions\Booking\ExpireBookings;
use App\Enums\BookingStatus;
use App\Enums\CreditLedgerEntryType;
use App\Enums\PaymentMethod;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

uses(RefreshDatabase::class);

// The Store Owner booking flow (redesign/booking-flow.html): every state the owner sees from a
// pending request to an active booking, and every mutation on the way.

function flowShopper(): User
{
    $user = User::factory()->shopper()->create(['first_name' => 'Juan', 'last_name' => 'Santos']);
    $user->shopperProfile()->create();

    return $user;
}

function flowStore(): Store
{
    $store = Store::factory()->create();
    $store->settings()->update([
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '1000.00',
        'deferred_cod_premium_rate' => '3.00',
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '5000.00',
        'mixed_cod_funding_enabled' => true,
    ]);
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234821']);

    return $store->refresh();
}

/** @return array{0: int, 1: User} */
function flowBooking(Store $store, array $payload, string $key): array
{
    $shopper = flowShopper();
    $id = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$key}-create")
        ->postJson('/api/v1/bookings', ['store_id' => $store->id, 'terms_version' => 'v1', ...$payload])
        ->assertCreated()->json('data.id');

    return [$id, $shopper];
}

/** On-Demand, one COD parcel the store advances (Deferred), the fee in cash at the claim: Juan's #1042. */
function flowDeferred(Store $store, string $key): array
{
    return flowBooking($store, [
        'booking_type' => 'on_demand',
        'service_fee_payment_method' => 'cash',
        'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '650.00', 'deferred_cod_requested' => true]],
    ], $key);
}

/** Pre-Scheduled, three parcels paid by GCash before arrival: Ella's #1046. */
function flowScheduled(Store $store, string $key): array
{
    return flowBooking($store, bulkPayload($store, 'pre_scheduled'), $key);
}

/** Walk-In with mixed COD funding, part GCash and part cash: Ella's #1052. */
function flowMixed(Store $store, string $key): array
{
    return flowBooking($store, [
        'booking_type' => 'walk_in',
        'service_fee_payment_method' => 'gcash',
        'parcels' => [[
            'size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '1000.00', 'deferred_cod_requested' => false,
            'cod_funding' => ['mode' => 'mixed', 'digital_payment_provider' => 'gcash', 'digital_cod_amount' => '600.00', 'cash_cod_amount' => '400.00'],
        ]],
    ], $key);
}

function flowQr(User $shopper, int $bookingId): string
{
    return test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")->assertOk()->json('data.booking_qr');
}

function flowAccept(Store $store, int $bookingId, string $key, array $body = []): TestResponse
{
    return test()->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", $body);
}

function flowSubmit(User $shopper, int $bookingId, string $key, array $body = ['external_reference' => 'GCASH-0921']): int
{
    return test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", $body)->assertCreated()->json('data.id');
}

function flowOwner(Store $store): TestCase
{
    return test()->withToken(bookingActor($store->owner->user));
}

// review-single, request-urgent, accept, awaiting-juan
it('shows an all-deferred On-Demand request with its reply deadline, then makes it active on acceptance alone', function () {
    $store = flowStore();
    [$id] = flowDeferred($store, 'juan');

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.booking_type', 'on_demand')
        ->assertJsonPath('data.response_deadline_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.shopper.first_name', 'Juan')
        ->assertJsonPath('data.shopper.last_initial', 'S.')
        ->assertJsonPath('data.parcels.0.cod_amount', '650.00')
        // What the store collects at pickup is priced before it accepts, from today's settings.
        ->assertJsonPath('data.parcels.0.deferred_cod.reimbursement_breakdown.premium_rate', '3.00')
        ->assertJsonPath('data.parcels.0.deferred_cod.reimbursement_breakdown.is_estimate', true)
        ->assertJsonPath('data.parcels.0.deferred_cod.reimbursement_breakdown.options', [[
            'payment_method' => 'cash', 'conversion_fee' => '0.00', 'premium_fee' => '20.00', 'service_fee' => '25.00', 'total_due' => '695.00',
        ]])
        ->assertJsonPath('data.acceptance_check.credits', ['required' => 1, 'available' => 10, 'is_available' => true])
        ->assertJsonPath('data.acceptance_check.capacity', ['required' => 1, 'available' => 5, 'is_available' => true]);

    flowAccept($store, $id, 'juan-accept')->assertOk()
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.payment_due_at', null)
        ->assertJsonPath('data.payment_deadline_at', null)
        ->assertJsonPath('data.shopper.last_initial', 'S.')
        // Accepting snapshots the same figures, so the estimate becomes the committed amount.
        ->assertJsonPath('data.parcels.0.deferred_cod.reimbursement_breakdown.is_estimate', false)
        ->assertJsonPath('data.parcels.0.deferred_cod.reimbursement_breakdown.options.0.total_due', '695.00')
        ->assertJsonMissingPath('data.acceptance_check');
});

// review-bulk
it('shows each Pre-Scheduled parcel with its arrival window and the payment due before arrival', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'ella');

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.booking_type', 'pre_scheduled')
        ->assertJsonPath('data.parcel_summary.total', 3)
        ->assertJsonPath('data.parcels.0.expected_from', now('Asia/Manila')->addDay()->toDateString())
        ->assertJsonPath('data.parcels.0.expected_until', now('Asia/Manila')->addDays(3)->toDateString())
        ->assertJsonPath('data.service_fee_payment_method', 'gcash')
        ->assertJsonPath('data.payment_breakdown.totals.digital_due', fn ($due) => $due !== null)
        ->assertJsonPath('data.acceptance_check.credits.required', 3);
});

// request-no-credits
it('tells the owner when a pending request needs more credits or spaces than the store has, and refuses the accept', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'short');
    $store->creditLedgerEntries()->create(['source_key' => 'test-debit', 'actor_user_id' => $store->owner->user_id, 'entry_type' => CreditLedgerEntryType::AdjustmentDebit, 'delta' => -9, 'occurred_at' => now()]);

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.acceptance_check.credits', ['required' => 3, 'available' => 1, 'is_available' => false])
        ->assertJsonPath('data.acceptance_check.capacity.is_available', true);
    flowAccept($store, $id, 'short-accept')->assertUnprocessable()->assertJsonPath('errors.domain.0', 'STORE_NOT_BOOKABLE');

    $store->settings()->update(['max_parcel_capacity' => 2]);
    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.acceptance_check.capacity', ['required' => 3, 'available' => 2, 'is_available' => false]);

    // The check is for the owning store only and only while the request is open.
    flowOwner($store)->getJson('/api/v1/store-owner/bookings?status=pending')->assertOk()
        ->assertJsonMissingPath('data.0.acceptance_check');
});

// request-expired
it('closes an unanswered On-Demand request when its reply window ends', function () {
    $store = flowStore();
    [$id] = flowDeferred($store, 'expire');
    $this->travelTo(Booking::findOrFail($id)->response_deadline_at->addMinute());
    app(ExpireBookings::class)->handleDue();

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'expired')
        ->assertJsonPath('data.expired_at', fn ($at) => $at !== null)
        ->assertJsonMissingPath('data.acceptance_check');
    flowAccept($store, $id, 'expire-accept')->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION');
});

// Accept booking: refusals
it('refuses an accept after the reply window, and a second accept of a decided request', function () {
    $store = flowStore();
    [$late] = flowDeferred($store, 'late');
    $this->travelTo(Booking::findOrFail($late)->response_deadline_at->addSecond());
    flowAccept($store, $late, 'late-accept')->assertConflict()
        ->assertJsonPath('errors.domain.0', 'BOOKING_RESPONSE_EXPIRED')
        ->assertJsonPath('message', 'The response window for this booking has expired.');
    $this->travelBack();

    [$id] = flowScheduled($store, 'twice');
    flowAccept($store, $id, 'twice-1')->assertOk();
    flowAccept($store, $id, 'twice-2')->assertConflict()
        ->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION')
        ->assertJsonPath('message', 'Only a pending booking may be accepted.');
});

it('refuses an accept when the last space was taken in the meantime', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'race');
    // Another acceptance takes the spaces after this one passed its eligibility check (whose last
    // query reads the credit ledger) but before it reserves them.
    $raced = false;
    DB::listen(function ($query) use (&$raced, $store) {
        if (! $raced && str_contains($query->sql, 'store_credit_ledger_entries')) {
            $raced = true;
            DB::table('store_settings')->where('store_id', $store->id)->update(['reserved_parcel_count' => 4]);
        }
    });

    flowAccept($store, $id, 'race-accept')->assertConflict()
        ->assertJsonPath('errors.domain.0', 'CAPACITY_EXCEEDED')
        ->assertJsonPath('message', 'The selected store has no remaining capacity.');
});

it('refuses an On-Demand booking that carries a cash payment the shopper cannot make', function () {
    $store = flowStore();
    [$id] = flowBooking($store, bookingPayload($store, 'on_demand'), 'cash-od');
    Booking::whereKey($id)->update(['payment_method' => PaymentMethod::Cash]);

    flowAccept($store, $id, 'cash-od-accept')->assertUnprocessable()->assertJsonPath('errors.domain.0', 'ON_DEMAND_CASH_UNSUPPORTED');
});

it('refuses a Pre-Scheduled accept while a parcel has no delivery date', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'undated');
    Booking::findOrFail($id)->parcels()->update(['expected_until' => null]);

    flowAccept($store, $id, 'undated-accept')->assertConflict()->assertJsonPath('errors.domain.0', 'BOOKING_SCHEDULE_REQUIRED');
});

it('validates the accept and never lets another owner decide the request', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'guard');

    flowOwner(flowStore())->withHeader('Idempotency-Key', 'guard-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertNotFound();
    $this->withToken(bookingActor($store->owner->user))->withHeaders(['Idempotency-Key' => ''])
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    flowAccept($store, $id, 'guard-qr', ['booking_qr' => 'not-for-this-type'])->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
});

// decline, declined
it('declines a request with one free-text reason the shopper sees', function () {
    $store = flowStore();
    [$id] = flowDeferred($store, 'decline');
    $owner = $store->owner->user;

    flowOwner(flowStore())->withHeader('Idempotency-Key', 'decline-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'Not enough space'])->assertNotFound();
    $this->withToken(bookingActor($owner))->withHeader('Idempotency-Key', 'decline-short')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'no'])->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->withHeader('Idempotency-Key', 'decline-long')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => str_repeat('a', 501)])->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->withHeader('Idempotency-Key', 'decline-ok')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'Not enough space. We can\'t take it today.'])->assertOk()
        ->assertJsonPath('data.status', 'declined')
        ->assertJsonPath('data.decision_reason', 'Not enough space. We can\'t take it today.')
        ->assertJsonPath('data.declined_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.shopper.first_name', 'Juan');
    $this->withHeader('Idempotency-Key', 'decline-again')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'Changed my mind'])->assertConflict()
        ->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION')
        ->assertJsonPath('message', 'Only a pending booking may be declined.');
});

it('declines a Walk-In request only with its booking QR', function () {
    $store = flowStore();
    [$id, $shopper] = flowBooking($store, bulkPayload($store), 'walk-decline');
    $qr = flowQr($shopper, $id);

    flowOwner($store)->withHeader('Idempotency-Key', 'walk-decline-noqr')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'Store unavailable'])->assertUnprocessable()->assertJsonValidationErrors('booking_qr');
    $this->withHeader('Idempotency-Key', 'walk-decline-ok')
        ->postJson("/api/v1/store-owner/bookings/{$id}/decline", ['reason' => 'Store unavailable', 'booking_qr' => $qr])
        ->assertOk()->assertJsonPath('data.status', 'declined');
});

// awaiting, awaiting-liza
it('waits for the shopper\'s transfer to the store\'s receiving account after accepting a remote booking', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'wait');
    flowAccept($store, $id, 'wait-accept')->assertOk()->assertJsonPath('data.status', 'payment_required');
    $booking = Booking::findOrFail($id);

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.accepted_at', $booking->accepted_at->toIso8601String())
        ->assertJsonPath('data.payment_deadline_at', $booking->payment_due_at->toIso8601String())
        ->assertJsonPath('data.open_payment_references', [])
        ->assertJsonPath('data.payment_outstanding.0.payment_method', 'gcash')
        ->assertJsonPath('data.payment_receiver_instructions.0.provider', 'gcash')
        ->assertJsonPath('data.payment_receiver_instructions.0.masked_identifier', fn ($masked) => str_ends_with($masked, '4821'))
        ->assertJsonPath('data.payment_review_state.is_paused', false);
});

// proof-review, payments-wallet-match, proof-review-bea
it('pauses the deadline while a submitted proof waits, and serves the proof with its variance only to this owner', function () {
    Storage::fake('local');
    $store = flowStore();
    [$id, $shopper] = flowScheduled($store, 'proof');
    flowAccept($store, $id, 'proof-accept')->assertOk();
    $refId = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'proof-submit')
        ->post("/api/v1/bookings/{$id}/payment-references", ['external_reference' => '092112345678', 'proof' => UploadedFile::fake()->image('proof.jpg')], ['Accept' => 'application/json'])
        ->assertCreated()->json('data.id');

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.payment_review_state.is_paused', true)
        ->assertJsonPath('data.payment_deadline_at', null)
        ->assertJsonPath('data.open_payment_references.0.id', $refId);
    flowOwner($store)->getJson("/api/v1/store-owner/payment-references/{$refId}")->assertOk()
        ->assertJsonPath('data.external_reference', '092112345678')
        ->assertJsonPath('data.proof_available', true)
        ->assertJsonPath('data.variance_classification', 'exact')
        ->assertJsonPath('data.variance_amount', '0.00')
        ->assertJsonPath('data.submitted_amount', fn ($amount) => $amount !== null);
    flowOwner($store)->get("/api/v1/store-owner/payment-references/{$refId}/proof")->assertOk();

    $other = flowStore();
    flowOwner($other)->getJson("/api/v1/store-owner/payment-references/{$refId}")->assertNotFound();
    flowOwner($other)->get("/api/v1/store-owner/payment-references/{$refId}/proof", ['Accept' => 'application/json'])->assertNotFound();
});

// payment-confirm, payment-confirm-bea, activated, activated-bea
it('confirms a matched transfer and activates the booking, once and only for this owner', function () {
    $store = flowStore();
    [$id, $shopper] = flowScheduled($store, 'confirm');
    flowAccept($store, $id, 'confirm-accept')->assertOk();
    $refId = flowSubmit($shopper, $id, 'confirm-submit');

    flowOwner(flowStore())->withHeader('Idempotency-Key', 'confirm-foreign')
        ->postJson("/api/v1/store-owner/payment-references/{$refId}/confirm")->assertNotFound();
    $this->withToken(bookingActor($store->owner->user))->withHeaders(['Idempotency-Key' => ''])
        ->postJson("/api/v1/store-owner/payment-references/{$refId}/confirm")->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    flowOwner($store)->withHeader('Idempotency-Key', 'confirm-ok')
        ->postJson("/api/v1/store-owner/payment-references/{$refId}/confirm")->assertOk()->assertJsonPath('data.status', 'confirmed');

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.activated_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.payment_outstanding', []);
});

it('refuses to confirm a payment that was already reviewed or whose booking closed', function () {
    $store = flowStore();
    [$id, $shopper] = flowScheduled($store, 'closed');
    flowAccept($store, $id, 'closed-accept')->assertOk();
    $rejected = flowSubmit($shopper, $id, 'closed-submit-1');
    flowOwner($store)->withHeader('Idempotency-Key', 'closed-reject')
        ->postJson("/api/v1/store-owner/payment-references/{$rejected}/reject", ['reason' => 'Reference does not match'])->assertOk();

    flowOwner($store)->withHeader('Idempotency-Key', 'closed-confirm-rejected')
        ->postJson("/api/v1/store-owner/payment-references/{$rejected}/confirm")->assertConflict()
        ->assertJsonPath('errors.domain.0', 'PAYMENT_INVALID_TRANSITION')
        ->assertJsonPath('message', 'Only submitted or cash-due payments may be confirmed.');

    $open = flowSubmit($shopper, $id, 'closed-submit-2');
    Booking::whereKey($id)->update(['status' => BookingStatus::Cancelled]);
    flowOwner($store)->withHeader('Idempotency-Key', 'closed-confirm-cancelled')
        ->postJson("/api/v1/store-owner/payment-references/{$open}/confirm")->assertConflict()
        ->assertJsonPath('errors.domain.0', 'PAYMENT_INVALID_TRANSITION')
        ->assertJsonPath('message', 'Payments cannot be confirmed after the booking payment window closes.');
});

// proof-correction, proof-returned, payment-deadline
it('returns a proof once with a correction window, then cancels on the second rejection', function () {
    $store = flowStore();
    [$id, $shopper] = flowScheduled($store, 'correct');
    flowAccept($store, $id, 'correct-accept')->assertOk();
    $first = flowSubmit($shopper, $id, 'correct-submit-1');

    flowOwner(flowStore())->withHeader('Idempotency-Key', 'correct-foreign')
        ->postJson("/api/v1/store-owner/payment-references/{$first}/reject", ['reason' => 'Reference does not match'])->assertNotFound();
    flowOwner($store)->withHeader('Idempotency-Key', 'correct-short')
        ->postJson("/api/v1/store-owner/payment-references/{$first}/reject", ['reason' => 'no'])->assertUnprocessable()->assertJsonValidationErrors('reason');
    flowOwner($store)->withHeader('Idempotency-Key', 'correct-1')
        ->postJson("/api/v1/store-owner/payment-references/{$first}/reject", ['reason' => 'The reference doesn\'t match.'])->assertOk()
        ->assertJsonPath('data.status', 'rejected');

    $booking = Booking::findOrFail($id);
    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.payment_correction_due_at', $booking->payment_correction_due_at->toIso8601String())
        ->assertJsonPath('data.payment_deadline_at', $booking->payment_correction_due_at->toIso8601String())
        ->assertJsonPath('data.payment_review_state.rejected_attempts', 1);
    // The returned proof and its reason stay findable from the booking.
    flowOwner($store)->getJson("/api/v1/store-owner/payment-references?booking_id={$id}&status=rejected")->assertOk()
        ->assertJsonPath('data.*.id', [$first])
        ->assertJsonPath('data.0.rejection_reason', 'The reference doesn\'t match.');
    flowOwner($store)->getJson("/api/v1/store-owner/payment-references?booking_id={$id}")->assertOk()->assertJsonPath('data', []);
    flowOwner($store)->getJson('/api/v1/store-owner/payment-references?booking_id=abc')->assertUnprocessable()->assertJsonValidationErrors('booking_id');

    $second = flowSubmit($shopper, $id, 'correct-submit-2', ['external_reference' => 'GCASH-AGAIN']);
    flowOwner($store)->withHeader('Idempotency-Key', 'correct-2')
        ->postJson("/api/v1/store-owner/payment-references/{$second}/reject", ['reason' => 'Still no matching transfer.'])->assertOk();
    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.cancellation_reason', 'payment_expired')
        ->assertJsonPath('data.cancelled_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.payment_review_state.rejected_attempts', 2);
});

it('cancels a booking whose payment window passed with nothing submitted', function () {
    $store = flowStore();
    [$id] = flowScheduled($store, 'lapse');
    flowAccept($store, $id, 'lapse-accept')->assertOk();
    $this->travelTo(Booking::findOrFail($id)->payment_due_at->addMinute());
    app(ExpireBookings::class)->handleDue();

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.cancellation_reason', 'payment_expired')
        ->assertJsonPath('data.payment_review_state.rejected_attempts', 0);
    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0);
});

it('only rejects a submitted digital payment', function () {
    $store = flowStore();
    [$id, $shopper] = flowBooking($store, bulkPayload($store), 'cash-reject');
    flowAccept($store, $id, 'cash-reject-accept', ['booking_qr' => flowQr($shopper, $id)])->assertOk();
    $cashDue = Booking::findOrFail($id)->paymentReferences()->where('status', 'cash_due')->value('id');

    flowOwner($store)->withHeader('Idempotency-Key', 'cash-reject-1')
        ->postJson("/api/v1/store-owner/payment-references/{$cashDue}/reject", ['reason' => 'Wrong amount'])->assertConflict()
        ->assertJsonPath('errors.domain.0', 'PAYMENT_INVALID_TRANSITION')
        ->assertJsonPath('message', 'Only submitted digital booking payments may be rejected.');
});

// awaiting-mixed, payment-cash-due, payment-partial
it('reports the wallet and cash portions of a mixed Walk-In separately and confirms the counted cash', function () {
    $store = flowStore();
    [$id, $shopper] = flowMixed($store, 'mixed');
    flowAccept($store, $id, 'mixed-accept', ['booking_qr' => flowQr($shopper, $id)])->assertOk();
    $refId = flowSubmit($shopper, $id, 'mixed-submit');

    $view = flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.allowed_actions', ['confirm_cash_payment']);
    $outstanding = collect($view->json('data.payment_outstanding'))->pluck('amount', 'payment_method');
    expect($outstanding->keys()->sort()->values()->all())->toBe(['cash', 'gcash'])
        ->and(collect($view->json('data.open_payment_references'))->pluck('status')->sort()->values()->all())->toBe(['cash_due', 'submitted']);
    $cashDue = $outstanding['cash'];

    flowOwner(flowStore())->withHeader('Idempotency-Key', 'mixed-foreign')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => $cashDue])->assertNotFound();
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-zero')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => '0'])->assertUnprocessable()->assertJsonValidationErrors('submitted_amount');

    // Counted short: only what was counted is confirmed, against the first cash obligation, and
    // the rest stays due.
    $cashLine = collect($view->json('data.payment_obligations'))
        ->first(fn (array $row) => $row['payment_method'] === 'cash' && $row['due_stage'] === 'activation' && $row['direction'] === 'inbound');
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-part')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => '100.00'])->assertUnprocessable()
        ->assertJsonPath('errors.domain.0', 'PAYMENT_ALLOCATIONS_REQUIRED');
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-part-lines')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => '100.00', 'allocations' => [['payment_obligation_id' => $cashLine['id'], 'amount' => '100.00']]])->assertOk()
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.shopper.first_name', 'Juan');
    $partial = flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk();
    $confirmed = collect($partial->json('data.payment_obligations'))->sum(fn (array $row) => (float) $row['allocated_amount']);
    expect($confirmed)->toBe(100.0)
        ->and((float) collect($partial->json('data.payment_outstanding'))->firstWhere('payment_method', 'cash')['amount'])->toBe((float) $cashDue - 100);

    $rest = number_format((float) $cashDue - 100, 2, '.', '');
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-rest')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => $rest])->assertOk()
        ->assertJsonPath('data.status', 'payment_required');
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-wallet')
        ->postJson("/api/v1/store-owner/payment-references/{$refId}/confirm")->assertOk();
    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()->assertJsonPath('data.status', 'active');
});

// awaiting-walk-in
it('activates a cash Walk-In when the counted parcel fee is confirmed', function () {
    $store = flowStore();
    [$id, $shopper] = flowBooking($store, bookingPayload($store, 'walk_in'), 'walk-cash');
    flowAccept($store, $id, 'walk-cash-accept', ['booking_qr' => flowQr($shopper, $id)])->assertOk()
        ->assertJsonPath('data.payment_outstanding.0.payment_method', 'cash');
    $fee = Booking::findOrFail($id)->service_fee;

    flowOwner($store)->withHeader('Idempotency-Key', 'walk-cash-ok')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations", ['submitted_amount' => $fee])->assertOk()
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.shopper.last_initial', 'S.');
    // The cash placeholder the settlement replaced is superseded, never shown to the shopper as rejected.
    test()->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/payment-references")->assertOk()
        ->assertJsonPath('data.*.status', ['confirmed']);
});

it('refuses a Deferred COD request at a store that has Deferred COD off', function () {
    $store = flowStore();
    $store->settings()->update(['deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '0.00']);

    test()->withToken(bookingActor(flowShopper()))->withHeader('Idempotency-Key', 'deferred-off-create')
        ->postJson('/api/v1/bookings', [
            'store_id' => $store->id, 'terms_version' => 'v1', 'booking_type' => 'on_demand', 'service_fee_payment_method' => 'cash',
            'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '650.00', 'deferred_cod_requested' => true]],
        ])
        ->assertUnprocessable()
        ->assertJsonPath('errors.domain.0', 'DEFERRED_COD_NOT_ELIGIBLE');
});

it('does not count cash it superseded as a rejection, so a mixed booking still gets its one correction window', function () {
    $store = flowStore();
    [$id, $shopper] = flowMixed($store, 'mixed-reject');
    flowAccept($store, $id, 'mixed-reject-accept', ['booking_qr' => flowQr($shopper, $id)])->assertOk();
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-reject-cash')
        ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations")->assertOk();
    $refId = flowSubmit($shopper, $id, 'mixed-reject-submit');

    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.payment_review_state.rejected_attempts', 0);
    flowOwner($store)->withHeader('Idempotency-Key', 'mixed-reject-1')
        ->postJson("/api/v1/store-owner/payment-references/{$refId}/reject", ['reason' => 'Reference does not match'])->assertOk();
    flowOwner($store)->getJson("/api/v1/store-owner/bookings/{$id}")->assertOk()
        ->assertJsonPath('data.status', 'payment_required')
        ->assertJsonPath('data.payment_correction_due_at', fn ($at) => $at !== null)
        ->assertJsonPath('data.payment_review_state.rejected_attempts', 1);
});
