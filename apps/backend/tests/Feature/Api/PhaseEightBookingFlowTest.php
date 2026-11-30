<?php

use App\Enums\BookingCredentialStatus;
use App\Enums\BookingStatus;
use App\Enums\ClaimCredentialStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentAllocation;
use App\Models\PaymentReference;
use App\Models\PrivateFile;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StorePaymentMethod;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function phaseEightShopper(): User
{
    $shopper = User::factory()->shopper()->create();
    ShopperProfile::factory()->for($shopper)->create();

    return $shopper;
}

it('runs every booking type through payment, receipt, and release with exact capacity and credit accounting', function (string $type): void {
    Storage::fake('local');

    $shopper = phaseEightShopper();
    $store = Store::factory()->create();
    $initialCreditBalance = (int) $store->creditLedgerEntries()->sum('delta');

    $created = $this->withToken(bookingActor($shopper))
        ->withHeader('Idempotency-Key', "phase8-{$type}-create")
        ->postJson('/api/v1/bookings', bookingPayload($store, $type))
        ->assertCreated()
        ->assertJsonPath('data.status', BookingStatus::Pending->value);

    $bookingId = $created->json('data.id');
    $parcelId = $created->json('data.parcels.0.id');
    $bookingQr = null;
    $acceptancePayload = [];

    if ($type === 'walk_in') {
        $bookingQr = $this->withToken(bookingActor($shopper))
            ->getJson("/api/v1/bookings/{$bookingId}/booking-qr")
            ->assertOk()
            ->json('data.booking_qr');
        $this->withToken(bookingActor($store->owner->user))
            ->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $bookingQr])
            ->assertOk()
            ->assertJsonPath('data.valid', true);
        $acceptancePayload = ['booking_qr' => $bookingQr];
    }

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', "phase8-{$type}-accept")
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", $acceptancePayload)
        ->assertOk()
        ->assertJsonPath('data.status', BookingStatus::PaymentRequired->value);

    $booking = Booking::findOrFail($bookingId);
    expect($booking->accepted_at)->not->toBeNull()
        ->and($booking->activated_at)->toBeNull()
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(0)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(1)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and((int) $store->creditLedgerEntries()->sum('delta'))->toBe($initialCreditBalance)
        ->and($booking->events()->where('event_type', 'booking.accepted')->count())->toBe(1);

    if ($type === 'walk_in') {
        expect($booking->bookingCredentials()->firstOrFail()->status)->toBe(BookingCredentialStatus::Used);
        $this->withToken(bookingActor($store->owner->user))
            ->postJson('/api/v1/store-owner/booking-acceptances', ['booking_qr' => $bookingQr])
            ->assertOk()
            ->assertExactJson(['data' => ['valid' => false]]);
    }

    if ($type !== 'walk_in') {
        // On-Demand is paid online, so activation comes from submitted evidence the owner confirms
        // rather than from cash handed over at the counter.
        $feeReference = $this->withToken(bookingActor($shopper))
            ->withHeader('Idempotency-Key', "phase8-{$type}-fee")
            ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => 'GCASH-PHASE8'])
            ->assertCreated()
            ->json('data.id');
        $this->withToken(bookingActor($store->owner->user))
            ->withHeader('Idempotency-Key', "phase8-{$type}-fee-confirm")
            ->postJson("/api/v1/store-owner/payment-references/{$feeReference}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');
        expect(Booking::findOrFail($bookingId)->status)->toBe(BookingStatus::Active);
    } else {
        $this->withToken(bookingActor($store->owner->user))
            ->withHeader('Idempotency-Key', "phase8-{$type}-cash-confirm")
            ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")
            ->assertOk()
            ->assertJsonPath('data.status', BookingStatus::Active->value);
    }

    $booking->refresh();
    expect($booking->activated_at)->not->toBeNull()
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(1)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(1)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and((int) $store->creditLedgerEntries()->sum('delta'))->toBe($initialCreditBalance)
        ->and($booking->events()->where('event_type', 'booking.activated')->count())->toBe(1);

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', "phase8-{$type}-receive")
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image("{$type}-receipt.jpg", 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.parcels.0.status', ParcelStatus::Received->value);

    expect($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(1)
        ->and((int) $store->creditLedgerEntries()->sum('delta'))->toBe($initialCreditBalance - 1)
        ->and(StoreCreditLedgerEntry::query()->where('source_key', "parcel-receipt:{$parcelId}")->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'parcel.received')->count())->toBe(1);

    $claimQr = $this->withToken(bookingActor($shopper))
        ->getJson("/api/v1/bookings/{$bookingId}/parcels/{$parcelId}/claim-qr")
        ->assertOk()
        ->json('data.qr_payload');
    $verificationId = $this->withToken(bookingActor($store->owner->user))
        ->postJson('/api/v1/store-owner/claim-verifications', ['qr_payload' => $claimQr])
        ->assertCreated()
        ->assertJsonPath('data.result', 'valid')
        ->json('data.id');

    foreach (range(1, 2) as $attempt) {
        $this->withToken(bookingActor($store->owner->user))
            ->withHeader('Idempotency-Key', "phase8-{$type}-release")
            ->postJson("/api/v1/store-owner/claim-verifications/{$verificationId}/complete")
            ->assertOk()
            ->assertJsonPath('data.result', 'completed');
    }

    $booking->refresh();
    expect($booking->status)->toBe(BookingStatus::Completed)
        ->and($booking->completed_at)->not->toBeNull()
        ->and($booking->parcels()->firstOrFail()->status)->toBe(ParcelStatus::Claimed)
        ->and($booking->parcels()->firstOrFail()->claimCredentials()->firstOrFail()->status)->toBe(ClaimCredentialStatus::Used)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and((int) $store->creditLedgerEntries()->sum('delta'))->toBe($initialCreditBalance - 1)
        ->and($booking->events()->where('event_type', 'parcel.claimed')->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'booking.completed')->count())->toBe(1);
})->with(['walk_in', 'pre_scheduled', 'on_demand']);

it('keeps an uploaded digital payment proof submitted and receipt-ineligible until owner confirmation', function (): void {
    Storage::fake('local');

    $shopper = phaseEightShopper();
    $store = Store::factory()->create();
    StorePaymentMethod::factory()->for($store)->create([
        'method' => 'gcash',
        'account_identifier' => '09171234567',
        'instructions' => 'Send the exact amount.',
    ]);
    $payload = bookingPayload($store);
    $payload['service_fee_payment_method'] = 'gcash';

    $created = $this->withToken(bookingActor($shopper))
        ->withHeader('Idempotency-Key', 'phase8-proof-create')
        ->postJson('/api/v1/bookings', $payload)
        ->assertCreated();
    $bookingId = $created->json('data.id');
    $parcelId = $created->json('data.parcels.0.id');

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', 'phase8-proof-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept")
        ->assertOk()
        ->assertJsonPath('data.status', BookingStatus::PaymentRequired->value);

    $paymentId = $this->withToken(bookingActor($shopper))
        ->withHeader('Idempotency-Key', 'phase8-proof-submit')
        ->post("/api/v1/bookings/{$bookingId}/payment-references", [
            'external_reference' => 'PHASE8-PROOF-001',
            'proof' => UploadedFile::fake()->image('payment-proof.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertCreated()
        ->assertJsonPath('data.status', PaymentStatus::Submitted->value)
        ->json('data.id');

    $booking = Booking::findOrFail($bookingId);
    $payment = PaymentReference::findOrFail($paymentId);
    expect($payment->status)->toBe(PaymentStatus::Submitted)
        ->and($payment->proof_file_id)->not->toBeNull()
        ->and(PrivateFile::query()->whereKey($payment->proof_file_id)->exists())->toBeTrue()
        ->and($payment->verified_by_user_id)->toBeNull()
        ->and($payment->verified_at)->toBeNull()
        ->and($payment->allocations()->count())->toBe(0)
        ->and(PaymentAllocation::query()->whereHas('obligation', fn (Builder $query): Builder => $query->where('booking_id', $bookingId))->count())->toBe(0)
        ->and($booking->status)->toBe(BookingStatus::PaymentRequired)
        ->and($booking->activated_at)->toBeNull()
        ->and($booking->parcels()->firstOrFail()->reservation_expires_at)->toBeNull();

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', 'phase8-proof-receive-before-confirmation')
        ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
            'receipt_photo' => UploadedFile::fake()->image('too-early.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertConflict()
        ->assertJsonPath('errors.domain.0', 'BOOKING_INVALID_TRANSITION');

    $this->withToken(bookingActor($store->owner->user))
        ->withHeader('Idempotency-Key', 'phase8-proof-confirm')
        ->postJson("/api/v1/store-owner/payment-references/{$paymentId}/confirm")
        ->assertOk()
        ->assertJsonPath('data.status', PaymentStatus::Confirmed->value);

    $payment->refresh();
    $booking->refresh();
    expect($payment->verified_by_user_id)->toBe($store->owner->user_id)
        ->and($payment->verified_at)->not->toBeNull()
        ->and($payment->allocations()->count())->toBe(1)
        ->and($booking->status)->toBe(BookingStatus::Active)
        ->and($booking->activated_at)->not->toBeNull()
        ->and($booking->parcels()->firstOrFail()->reservation_expires_at)->not->toBeNull();
});
