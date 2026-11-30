<?php

use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\StorePaymentMethod;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function journeyShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

it('exposes account scoped options and restricts only unresolved deferred defaults', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $defaultBooking = Booking::factory()->create(['shopper_profile_id' => $shopper->shopperProfile->id]);
    $parcel = Parcel::factory()->for($defaultBooking)->create();
    $default = $parcel->deferredCodRecord()->create(['status' => 'defaulted', 'cod_amount' => '100.00', 'max_coverage' => '1000.00', 'requested_at' => now()]);
    $token = bookingActor($shopper);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/booking-options')->assertOk()
        ->assertJsonPath('data.deferred_cod_eligible', false)->assertJsonPath('data.maximum_parcels', 5)
        ->assertJsonPath('data.timezone', 'Asia/Manila');
    $payload = bookingPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = 'cash';
    $payload['parcels'][0] = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '100.00', 'deferred_cod_requested' => true];
    $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", $payload)->assertOk()
        ->assertJsonPath('data.is_available', false)->assertJsonFragment(['deferred_cod_unresolved_default']);
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'restricted')->postJson('/api/v1/bookings', $payload)->assertConflict();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'prepaid-allowed')->postJson('/api/v1/bookings', bookingPayload($store, 'on_demand'))->assertCreated();
    $default->update(['status' => 'reimbursed']);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/booking-options')->assertOk()->assertJsonPath('data.deferred_cod_eligible', true);
});

it('retains submitted prices across acceptance for one and five parcels of every type', function (string $type, int $count) {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $payload = bookingPayload($store, $type);
    $payload['parcels'] = array_fill(0, $count, $payload['parcels'][0]);
    $token = bookingActor($shopper);
    $created = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'journey-create')->postJson('/api/v1/bookings', $payload)->assertCreated();
    $id = $created->json('data.id');
    $snapshot = $created->json('data.submitted_pricing_snapshot');
    expect($snapshot['totals']['service_fee'])->toBe($created->json('data.service_fee'));
    $accept = $type === 'walk_in' ? ['booking_qr' => $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}/booking-qr")->json('data.booking_qr')] : [];
    $store->settings()->update(['small_parcel_fee' => '40.00']);
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'journey-accept')
        ->postJson("/api/v1/store-owner/bookings/{$id}/accept", $accept)->assertOk()->assertJsonPath('data.status', 'payment_required');
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$id}")->assertOk()->assertJsonPath('data.submitted_pricing_snapshot', $snapshot);
    if ($type !== 'walk_in') {
        // On-Demand is paid online, so there is no cash for the owner to confirm at the counter.
        $feeReference = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'journey-fee')
            ->postJson("/api/v1/bookings/{$id}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-JOURNEY'])
            ->assertCreated()->json('data.id');
        $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'journey-fee-confirm')
            ->postJson("/api/v1/store-owner/payment-references/{$feeReference}/confirm")->assertOk();
        expect(Booking::findOrFail($id)->status->value)->toBe('active');
    } else {
        $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'journey-cash')
            ->postJson("/api/v1/store-owner/bookings/{$id}/cash-confirmations")->assertOk()->assertJsonPath('data.status', 'active');
    }
    expect(fn () => Booking::findOrFail($id)->update(['submitted_pricing_snapshot' => null]))->toThrow(LogicException::class);
})->with(['walk_in', 'pre_scheduled', 'on_demand'])->with([1, 5]);

it('returns typed deferred cash and digital estimates without charging principal now', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '2000.00', 'cod_conversion_enabled' => true, 'cod_conversion_rate' => '2.00', 'digital_cod_prefunding_enabled' => true, 'max_digital_cod_amount' => '2000.00']);
    // Beside a prefunded parcel the booking still pays online, so both reimbursement methods are
    // open to the shopper and both are quoted.
    $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand', 'service_fee_payment_method' => serviceFeeMethodFor($store, 'on_demand'),
        'parcels' => [
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '1250.00', 'deferred_cod_requested' => true],
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '100.00', 'deferred_cod_requested' => false, 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']],
        ],
    ])->assertOk()->assertJsonPath('data.deferred_reimbursement_estimates.0.cash.total_due', '1250.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital.total_due', '1275.00');

    // All-Deferred: one cash payment at the counter, so no digital total is quoted at all.
    $this->withToken(bookingActor($shopper))->postJson("/api/v1/stores/{$store->id}/booking-quote", [
        'booking_type' => 'on_demand', 'service_fee_payment_method' => 'cash',
        'parcels' => [['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '1250.00', 'deferred_cod_requested' => true]],
    ])->assertOk()->assertJsonPath('data.deferred_reimbursement_estimates.0.cash.total_due', '1250.00')
        ->assertJsonPath('data.deferred_reimbursement_estimates.0.digital', null)
        ->assertJsonPath('data.payment_breakdown.totals.cod_conversion_fee', '0.00');
});

it('recovers creation and cancellation without leaking another shoppers operations', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $token = bookingActor($shopper);
    $payload = bookingPayload($store, 'on_demand');
    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'lost-create')->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'lost-create')->postJson('/api/v1/bookings', $payload)->assertCreated()->assertJsonPath('data.id', $id);
    $lookup = '/api/v1/shopper-operations?scope=booking.create&key=lost-create';
    $this->withToken(bookingActor($shopper))->getJson($lookup)->assertOk()->assertJsonPath('data.status', 'completed')->assertJsonPath('data.booking_id', $id)->assertJsonMissingPath('data.request_hash');
    $this->withToken(bookingActor(journeyShopper()))->getJson($lookup)->assertOk()->assertJsonPath('data.status', 'unknown')->assertJsonPath('data.booking_id', null);
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'lost-cancel')->postJson("/api/v1/bookings/{$id}/cancel", ['reason' => 'Changed plans'])->assertOk();
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/shopper-operations?scope=booking.cancel&key=lost-cancel')->assertOk()->assertJsonPath('data.booking_id', $id);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/shopper-operations?scope=booking.accept&key=x')->assertUnprocessable();
    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/booking-options')->assertForbidden();
});

it('searches server store names literally with a bounded query', function () {
    $store = Store::factory()->create(['name' => 'Journey 100% Store']);
    Store::factory()->create(['name' => 'Unrelated']);
    $shopper = journeyShopper();
    $token = bookingActor($shopper);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/stores?search=100%25')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $store->id);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/stores?search='.str_repeat('a', 101))->assertUnprocessable();
});

it('streams only an accepted bookings snapshotted private payment QR to its shopper', function () {
    Storage::fake('local');
    Storage::disk('local')->put('qr.png', 'private-image');
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $file = PrivateFile::factory()->create(['disk' => 'local', 'path' => 'qr.png', 'mime_type' => 'image/png']);
    StorePaymentMethod::factory()->for($store)->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567']);
    $payload = bookingPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = 'gcash';
    $token = bookingActor($shopper);
    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'qr-create')->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $url = "/api/v1/bookings/{$id}/payment-qr/gcash";
    $this->withToken(bookingActor($shopper))->get($url)->assertNotFound();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'qr-accept')->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertOk();
    Booking::findOrFail($id)->paymentReceiverSnapshots()->firstOrFail()->update(['private_qr_file_id' => $file->id]);
    $this->withToken(bookingActor($shopper))->get($url)->assertOk()->assertHeader('Cache-Control', 'no-store, private');
    $this->withToken(bookingActor(journeyShopper()))->get($url)->assertNotFound();
});

it('rechecks defaults at acceptance and explicit requests while allowing prefunded bookings', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '2000.00', 'digital_cod_prefunding_enabled' => true, 'max_digital_cod_amount' => '2000.00']);
    $payload = bookingPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = 'cash';
    $payload['parcels'][0] = ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => true, 'cod_amount' => '100.00', 'deferred_cod_requested' => true];
    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'before-default')->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $prior = Booking::factory()->create(['shopper_profile_id' => $shopper->shopperProfile->id]);
    Parcel::factory()->for($prior)->create()->deferredCodRecord()->create(['status' => 'defaulted', 'cod_amount' => '100.00', 'max_coverage' => '1000.00', 'requested_at' => now()]);
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'after-default-accept')->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_UNRESOLVED_DEFAULT');
    $payload['parcels'][0]['deferred_cod_requested'] = false;
    // On-Demand prefunding is digital: the shopper is away, so no cash reaches the counter, and
    // with nothing Deferred left the service fee goes back online too.
    $payload['service_fee_payment_method'] = serviceFeeMethodFor($store, 'on_demand');
    $payload['parcels'][0]['cod_funding'] = ['mode' => 'digital', 'digital_payment_provider' => 'gcash'];
    $ordinary = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'prefunded-allowed')->postJson('/api/v1/bookings', $payload)->assertCreated();
    $ordinaryId = $ordinary->json('data.id');
    $parcelId = $ordinary->json('data.parcels.0.id');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'explicit-default')->postJson("/api/v1/bookings/{$ordinaryId}/parcels/{$parcelId}/deferred-cod/request")->assertConflict()->assertJsonPath('errors.domain.0', 'DEFERRED_COD_UNRESOLVED_DEFAULT');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'prefunded-accept')->postJson("/api/v1/store-owner/bookings/{$ordinaryId}/accept")->assertOk();
});

it('recovers a lost payment response and never creates duplicate evidence', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    StorePaymentMethod::factory()->for($store)->create(['method' => 'gcash', 'account_identifier' => '09171234567']);
    $payload = bookingPayload($store, 'on_demand');
    $payload['service_fee_payment_method'] = 'gcash';
    $id = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'recover-pay-book')->postJson('/api/v1/bookings', $payload)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'recover-pay-accept')->postJson("/api/v1/store-owner/bookings/{$id}/accept")->assertOk();
    $payment = ['external_reference' => 'TRANSFER-RECOVERY'];
    $first = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'lost-payment')->postJson("/api/v1/bookings/{$id}/payment-references", $payment)->assertCreated()->json('data.id');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'lost-payment')->postJson("/api/v1/bookings/{$id}/payment-references", $payment)->assertCreated()->assertJsonPath('data.id', $first);
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/shopper-operations?scope=payment.booking.submit&key=lost-payment')->assertOk()->assertJsonPath('data.booking_id', $id)->assertJsonPath('data.payment_reference_id', $first);
    $this->withToken(bookingActor(journeyShopper()))->getJson('/api/v1/shopper-operations?scope=payment.booking.submit&key=lost-payment')->assertOk()->assertJsonPath('data.status', 'unknown')->assertJsonPath('data.payment_reference_id', null);
    expect(Booking::findOrFail($id)->paymentReferences()->where('status', 'submitted')->count())->toBe(1);
});

it('closes an unknown operation atomically and refuses a delayed submission with the same key', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $this->withToken(bookingActor($shopper));
    $operation = ['scope' => 'booking.create', 'key' => 'lost-before-server'];
    $this->postJson('/api/v1/shopper-operations/close', $operation)->assertOk()->assertJsonPath('data.status', 'closed');
    $this->postJson('/api/v1/shopper-operations/close', $operation)->assertOk()->assertJsonPath('data.status', 'closed');
    $this->getJson('/api/v1/shopper-operations?'.http_build_query($operation))->assertOk()->assertJsonPath('data.status', 'closed');
    $this->withHeader('Idempotency-Key', $operation['key'])->postJson('/api/v1/bookings', bookingPayload($store))
        ->assertStatus(410)->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CLOSED');
    expect(Booking::query()->count())->toBe(0);
    $other = journeyShopper();
    $this->withToken(bookingActor($other))->getJson('/api/v1/shopper-operations?'.http_build_query($operation))->assertOk()->assertJsonPath('data.status', 'unknown');
});

it('returns a completed operation when closing after a lost response without cancelling the booking', function () {
    $shopper = journeyShopper();
    $store = Store::factory()->create();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'completed-before-close');
    $id = $this->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated()->json('data.id');
    $this->postJson('/api/v1/shopper-operations/close', ['scope' => 'booking.create', 'key' => 'completed-before-close'])
        ->assertOk()->assertJsonPath('data.status', 'completed')->assertJsonPath('data.booking_id', $id);
    expect(Booking::findOrFail($id)->status->value)->toBe('pending');
});
