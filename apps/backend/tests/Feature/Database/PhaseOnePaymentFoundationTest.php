<?php

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\BookingCredentialStatus;
use App\Enums\BookingStatus;
use App\Enums\CodFundingMode;
use App\Enums\DisputeStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentPurpose;
use App\Models\Booking;
use App\Models\BookingCredential;
use App\Models\PaymentAdjustment;
use App\Models\PaymentAllocation;
use App\Models\PaymentDispute;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Models\PricingPolicy;
use App\Models\Store;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

it('defines bounded Phase 1 lifecycle payment and dispute values', function () {
    expect(BookingStatus::PaymentRequired->value)->toBe('payment_required')
        ->and(array_column(PaymentPurpose::cases(), 'value'))->toContain('booking_payment', 'cod_prefunding', 'refund', 'adjustment')
        ->and(array_column(CodFundingMode::cases(), 'value'))->toBe(['none', 'cash', 'digital', 'mixed', 'legacy_unspecified'])
        ->and(array_column(BookingCredentialStatus::cases(), 'value'))->toBe(['active', 'used', 'expired', 'invalidated'])
        ->and(array_column(PaymentObligationType::cases(), 'value'))->toContain('service_fee', 'cod_principal', 'cod_conversion_fee', 'deferred_cod_reimbursement', 'refund', 'adjustment')
        ->and(array_column(PaymentDirection::cases(), 'value'))->toBe(['inbound', 'outbound'])
        ->and(array_column(PaymentDueStage::cases(), 'value'))->toBe(['activation', 'claim', 'adjustment_resolution'])
        ->and(array_column(AdjustmentType::cases(), 'value'))->toContain('cod_increase', 'cod_decrease', 'underpayment', 'overpayment', 'refund', 'courier_refusal')
        ->and(array_column(AdjustmentStatus::cases(), 'value'))->toContain('proposed', 'shopper_approved', 'shopper_rejected', 'resolved', 'cancelled', 'disputed')
        ->and(array_column(DisputeStatus::cases(), 'value'))->toBe(['open', 'resolved', 'cancelled']);
});

it('keeps conversion capabilities disabled by default within approved bounds', function () {
    // The rate bounds moved from configuration to the Administrator pricing policy.
    expect(config('commercial.cod_conversion'))->toBeNull()
        ->and(PricingPolicy::current()->only(['conversion_rate_min', 'conversion_rate_max', 'conversion_rate_default']))
        ->toBe(['conversion_rate_min' => '2.00', 'conversion_rate_max' => '5.00', 'conversion_rate_default' => '2.00']);

    $settings = Store::factory()->create()->settings;

    expect($settings->digital_cod_prefunding_enabled)->toBeFalse()
        ->and($settings->cod_conversion_enabled)->toBeFalse()
        ->and($settings->cod_conversion_rate)->toBe('0.00')
        ->and($settings->max_digital_cod_amount)->toBe('0.00')
        ->and($settings->mixed_cod_funding_enabled)->toBeFalse();
});

it('creates the required payment indexes and foreign keys', function () {
    $obligationIndexes = collect(DB::select("PRAGMA index_list('payment_obligations')"))->pluck('name');
    $allocationIndexes = collect(DB::select("PRAGMA index_list('payment_allocations')"))->pluck('name');
    $allocationParents = collect(DB::select("PRAGMA foreign_key_list('payment_allocations')"))->pluck('table');
    $snapshotParents = collect(DB::select("PRAGMA foreign_key_list('payment_receiver_snapshots')"))->pluck('table');

    expect(Schema::hasTable('payment_obligations'))->toBeTrue()
        ->and($obligationIndexes)->toContain(
            'payment_obligations_source_key_unique',
            'payment_obligations_booking_id_direction_due_stage_index',
            'payment_obligations_parcel_id_obligation_type_index',
        )
        ->and($allocationIndexes)->toContain(
            'payment_allocations_source_key_unique',
            'payment_allocations_reference_obligation_unique',
            'payment_allocations_payment_obligation_id_allocated_at_index',
        )
        ->and($allocationParents)->toContain('payment_references', 'payment_obligations')
        ->and($snapshotParents)->toContain('bookings', 'private_files');
});

it('casts and hides encrypted booking credential and receiver snapshot data', function () {
    $booking = Booking::factory()->create([
        'store_terms_version_snapshot' => 'store-terms-v1',
        'store_terms_snapshot' => ['liability' => 'private acceptance terms'],
    ]);
    $credential = BookingCredential::factory()->for($booking)->create([
        'encrypted_payload' => 'private-booking-token',
    ]);
    $receiver = PaymentReceiverSnapshot::factory()->for($booking)->create([
        'account_identifier' => '09171234567',
        'masked_identifier' => '0917***4567',
        'payment_instructions' => 'Send only to the snapshotted account.',
    ]);

    expect(DB::table('bookings')->where('id', $booking->id)->value('store_terms_snapshot'))->not->toContain('private acceptance terms')
        ->and(DB::table('booking_credentials')->where('id', $credential->id)->value('encrypted_payload'))->not->toContain('private-booking-token')
        ->and(DB::table('payment_receiver_snapshots')->where('id', $receiver->id)->value('account_identifier'))->not->toContain('09171234567')
        ->and($booking->fresh()->store_terms_snapshot)->toBe(['liability' => 'private acceptance terms'])
        ->and($credential->fresh()->encrypted_payload)->toBe('private-booking-token')
        ->and($receiver->fresh()->account_identifier)->toBe('09171234567')
        ->and($booking->fresh()->toArray())->not->toHaveKeys(['store_terms_snapshot'])
        ->and($credential->fresh()->toArray())->not->toHaveKeys(['token_hash', 'encrypted_payload'])
        ->and($receiver->fresh()->toArray())->not->toHaveKeys(['account_identifier', 'payment_instructions', 'private_qr_file_id']);
});

it('enforces credential snapshot and allocation uniqueness', function () {
    $booking = Booking::factory()->create();
    $credential = BookingCredential::factory()->for($booking)->create(['generation' => 1]);

    expect(fn () => BookingCredential::factory()->for($booking)->create(['generation' => 1]))->toThrow(QueryException::class)
        ->and(fn () => BookingCredential::factory()->for($booking)->create(['token_hash' => $credential->token_hash]))->toThrow(QueryException::class);

    PaymentReceiverSnapshot::factory()->for($booking)->create(['provider' => 'gcash']);
    expect(fn () => PaymentReceiverSnapshot::factory()->for($booking)->create(['provider' => 'gcash']))->toThrow(QueryException::class);

    $allocation = PaymentAllocation::factory()->create();
    expect(fn () => PaymentAllocation::factory()->create([
        'payment_reference_id' => $allocation->payment_reference_id,
        'payment_obligation_id' => $allocation->payment_obligation_id,
    ]))->toThrow(QueryException::class);
});

it('casts new records and models refunds as outbound adjustment obligations', function () {
    $adjustment = PaymentAdjustment::factory()->create([
        'adjustment_type' => AdjustmentType::Refund,
        'status' => AdjustmentStatus::ShopperApproved,
    ]);
    $obligation = PaymentObligation::factory()->for($adjustment, 'adjustment')->create([
        'booking_id' => $adjustment->booking_id,
        'parcel_id' => $adjustment->parcel_id,
        'obligation_type' => PaymentObligationType::Refund,
        'direction' => PaymentDirection::Outbound,
        'due_stage' => PaymentDueStage::AdjustmentResolution,
        'amount' => '125.50',
    ]);
    $dispute = PaymentDispute::factory()->for($obligation, 'obligation')->create([
        'booking_id' => $obligation->booking_id,
        'parcel_id' => $obligation->parcel_id,
        'payment_adjustment_id' => $adjustment->id,
        'status' => DisputeStatus::Open,
    ]);

    expect($adjustment->fresh()->adjustment_type)->toBe(AdjustmentType::Refund)
        ->and($adjustment->fresh()->status)->toBe(AdjustmentStatus::ShopperApproved)
        ->and($obligation->fresh()->obligation_type)->toBe(PaymentObligationType::Refund)
        ->and($obligation->fresh()->direction)->toBe(PaymentDirection::Outbound)
        ->and($obligation->fresh()->due_stage)->toBe(PaymentDueStage::AdjustmentResolution)
        ->and($obligation->fresh()->adjustment->is($adjustment))->toBeTrue()
        ->and($dispute->fresh()->status)->toBe(DisputeStatus::Open);
});

it('prevents confirmed allocation evidence from being rewritten or deleted', function () {
    $allocation = PaymentAllocation::factory()->create();

    expect(fn () => $allocation->update(['amount' => '1.00']))->toThrow(LogicException::class)
        ->and(fn () => $allocation->delete())->toThrow(LogicException::class);
});
