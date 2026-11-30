<?php

use App\Enums\DeferredCodStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\BookingCredential;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentReference;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(DatabaseMigrations::class);

it('backfills populated legacy payment history without rewriting authoritative records', function () {
    $booking = Booking::factory()->create(['service_fee' => '60.00', 'currency' => 'PHP']);
    $shopperUserId = $booking->shopper->user_id;
    $parcels = collect([
        ['is_cod' => false, 'cod_amount' => '0.00', 'cod_funding_mode' => 'none', 'digital_cod_amount' => '0.00', 'cash_cod_amount' => '0.00', 'cod_conversion_rate' => '0.00', 'cod_conversion_fee' => '0.00', 'digital_expected_total' => '0.00', 'cash_expected_total' => '0.00'],
        ['is_cod' => true, 'cod_amount' => '100.00', 'cod_funding_mode' => 'legacy_unspecified'],
        ['is_cod' => true, 'cod_amount' => '200.00', 'cod_funding_mode' => 'legacy_unspecified'],
        ['is_cod' => true, 'cod_amount' => '300.00', 'cod_funding_mode' => 'legacy_unspecified'],
        ['is_cod' => true, 'cod_amount' => '400.00', 'cod_funding_mode' => 'legacy_unspecified'],
    ])->map(function (array $attributes, int $position) use ($booking): Parcel {
        $legacyUnknown = $attributes['is_cod'] ? [
            'digital_cod_amount' => null,
            'cash_cod_amount' => null,
            'cod_conversion_rate' => null,
            'cod_conversion_fee' => null,
            'digital_expected_total' => null,
            'cash_expected_total' => null,
        ] : [];

        return Parcel::factory()->for($booking)->create([...$attributes, ...$legacyUnknown, 'position' => $position + 1]);
    });

    $deferred = collect([
        DeferredCodStatus::Pending,
        DeferredCodStatus::PaidByStore,
        DeferredCodStatus::Reimbursed,
        DeferredCodStatus::Defaulted,
    ])->map(function (DeferredCodStatus $status, int $index) use ($parcels): DeferredCodRecord {
        $parcel = $parcels[$index + 1];

        return DeferredCodRecord::create([
            'parcel_id' => $parcel->id,
            'cod_amount' => $parcel->cod_amount,
            'max_coverage' => '1000.00',
            'status' => $status,
            'requested_at' => now()->subDays(2),
            'paid_by_store_at' => $status === DeferredCodStatus::Pending ? null : now()->subDay(),
            'reimbursed_at' => $status === DeferredCodStatus::Reimbursed ? now() : null,
            'defaulted_at' => $status === DeferredCodStatus::Defaulted ? now() : null,
        ]);
    });

    $serviceReferences = collect(PaymentStatus::cases())->map(fn (PaymentStatus $status): PaymentReference => PaymentReference::factory()->create([
        'booking_id' => $booking->id,
        'purpose' => PaymentPurpose::ServiceFee,
        'submitted_by_user_id' => $shopperUserId,
        'payment_method' => $status === PaymentStatus::CashDue ? PaymentMethod::Cash : PaymentMethod::Gcash,
        'amount' => '60.00',
        'status' => $status,
        'verified_at' => $status === PaymentStatus::Confirmed ? now() : null,
        'rejected_at' => $status === PaymentStatus::Rejected ? now() : null,
    ]));
    $submittedDeferred = PaymentReference::factory()->create([
        'booking_id' => $booking->id,
        'deferred_cod_record_id' => $deferred[1]->id,
        'purpose' => PaymentPurpose::DeferredCodReimbursement,
        'submitted_by_user_id' => $shopperUserId,
        'amount' => $deferred[1]->cod_amount,
        'status' => PaymentStatus::Submitted,
    ]);
    $confirmedDeferred = PaymentReference::factory()->create([
        'booking_id' => $booking->id,
        'deferred_cod_record_id' => $deferred[2]->id,
        'purpose' => PaymentPurpose::DeferredCodReimbursement,
        'submitted_by_user_id' => $shopperUserId,
        'amount' => $deferred[2]->cod_amount,
        'status' => PaymentStatus::Confirmed,
        'verified_at' => now(),
    ]);

    $sourceBefore = [
        'booking' => DB::table('bookings')->where('id', $booking->id)->select('id', 'status', 'service_fee', 'payment_status')->first(),
        'parcels' => DB::table('parcels')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'booking_id', 'is_cod', 'cod_amount', 'allocated_fee')->get()->all(),
        'deferred' => DB::table('deferred_cod_records')->whereIn('id', $deferred->pluck('id'))->orderBy('id')->select('id', 'parcel_id', 'cod_amount', 'status')->get()->all(),
        'references' => DB::table('payment_references')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'purpose', 'amount', 'status', 'external_reference')->get()->all(),
    ];
    $migrationPath = glob(database_path('migrations/*_add_phase_one_payment_foundations.php'))[0] ?? null;
    $phaseFourMigrationPath = glob(database_path('migrations/*_complete_phase_four_payment_gating.php'))[0] ?? null;
    $phaseFiveMigrationPath = glob(database_path('migrations/*_extend_manual_payment_verification.php'))[0] ?? null;
    $voidedObligationsMigrationPath = glob(database_path('migrations/*_add_voided_at_to_payment_obligations.php'))[0] ?? null;
    $phaseSixMigrationPath = glob(database_path('migrations/*_complete_phase_six_deferred_cod_reimbursement.php'))[0] ?? null;
    $phaseSevenMigrationPath = glob(database_path('migrations/*_complete_phase_seven_courier_settlement.php'))[0] ?? null;
    expect($migrationPath)->not->toBeNull();
    expect($phaseFourMigrationPath)->not->toBeNull();
    expect($phaseFiveMigrationPath)->not->toBeNull();
    expect($voidedObligationsMigrationPath)->not->toBeNull();
    expect($phaseSixMigrationPath)->not->toBeNull();
    expect($phaseSevenMigrationPath)->not->toBeNull();
    $migration = require $migrationPath;
    $phaseFourMigration = require $phaseFourMigrationPath;
    $phaseFiveMigration = require $phaseFiveMigrationPath;
    $voidedObligationsMigration = require $voidedObligationsMigrationPath;
    $phaseSixMigration = require $phaseSixMigrationPath;
    $phaseSevenMigration = require $phaseSevenMigrationPath;

    $phaseSevenMigration->down();
    $phaseSixMigration->down();
    $voidedObligationsMigration->down();
    $phaseFiveMigration->down();
    $phaseFourMigration->down();
    $migration->down();
    expect(Schema::hasTable('payment_obligations'))->toBeFalse()
        ->and(DB::table('bookings')->where('id', $booking->id)->select('id', 'status', 'service_fee', 'payment_status')->first())->toEqual($sourceBefore['booking'])
        ->and(DB::table('parcels')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'booking_id', 'is_cod', 'cod_amount', 'allocated_fee')->get()->all())->toEqual($sourceBefore['parcels'])
        ->and(DB::table('deferred_cod_records')->whereIn('id', $deferred->pluck('id'))->orderBy('id')->select('id', 'parcel_id', 'cod_amount', 'status')->get()->all())->toEqual($sourceBefore['deferred'])
        ->and(DB::table('payment_references')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'purpose', 'amount', 'status', 'external_reference')->get()->all())->toEqual($sourceBefore['references']);

    $migration->up();
    $phaseFourMigration->up();
    $phaseFiveMigration->up();
    $voidedObligationsMigration->up();
    $phaseSixMigration->up();
    $phaseSevenMigration->up();

    expect((int) DB::table('bookings')->where('id', $booking->id)->value('payment_workflow_version'))->toBe(1)
        ->and(DB::table('parcels')->where('id', $parcels[0]->id)->value('cod_funding_mode'))->toBe('none')
        ->and((float) DB::table('parcels')->where('id', $parcels[0]->id)->value('digital_expected_total'))->toBe(0.0)
        ->and(DB::table('parcels')->where('id', $parcels[1]->id)->value('cod_funding_mode'))->toBe('legacy_unspecified')
        ->and(DB::table('parcels')->where('id', $parcels[1]->id)->value('digital_cod_amount'))->toBeNull()
        ->and(DB::table('payment_receiver_snapshots')->count())->toBe(0)
        ->and(DB::table('payment_obligations')->where('booking_id', $booking->id)->count())->toBe(5)
        ->and(DB::table('payment_allocations')->count())->toBe(2);

    $confirmedService = $serviceReferences->firstWhere('status', PaymentStatus::Confirmed);
    expect((float) DB::table('payment_allocations')->where('payment_reference_id', $confirmedService->id)->value('amount'))->toBe(60.0)
        ->and((float) DB::table('payment_allocations')->where('payment_reference_id', $confirmedDeferred->id)->value('amount'))->toBe(300.0)
        ->and(DB::table('payment_allocations')->whereIn('payment_reference_id', $serviceReferences->reject(fn (PaymentReference $reference): bool => $reference->status === PaymentStatus::Confirmed)->pluck('id'))->count())->toBe(0)
        ->and(DB::table('payment_allocations')->where('payment_reference_id', $submittedDeferred->id)->count())->toBe(0);

    $snapshotsBeforeSettingsChange = DB::table('parcels')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'cod_funding_mode', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total')->get()->all();
    $obligationsBeforeSettingsChange = DB::table('payment_obligations')->where('booking_id', $booking->id)->orderBy('id')->get()->all();
    DB::table('store_settings')->where('store_id', $booking->store_id)->update([
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '5.00',
        'max_digital_cod_amount' => '9999.00',
        'mixed_cod_funding_enabled' => true,
    ]);

    expect(DB::table('parcels')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'cod_funding_mode', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total')->get()->all())->toEqual($snapshotsBeforeSettingsChange)
        ->and(DB::table('payment_obligations')->where('booking_id', $booking->id)->orderBy('id')->get()->all())->toEqual($obligationsBeforeSettingsChange)
        ->and(DB::table('payment_references')->where('booking_id', $booking->id)->orderBy('id')->select('id', 'purpose', 'amount', 'status', 'external_reference')->get()->all())->toEqual($sourceBefore['references']);

    DB::table('store_settings')->where('store_id', $booking->store_id)->update([
        'digital_cod_prefunding_enabled' => false,
        'cod_conversion_enabled' => false,
        'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00',
        'mixed_cod_funding_enabled' => false,
    ]);
    DB::table('payment_allocations')->delete();
    DB::table('payment_obligations')->delete();
    DB::table('confirmed_payment_reference_claims')->whereIn('payment_reference_id', DB::table('payment_references')->where('booking_id', $booking->id)->pluck('id'))->delete();
    DB::table('payment_references')->where('booking_id', $booking->id)->delete();
    DB::table('deferred_cod_records')->whereIn('id', $deferred->pluck('id'))->delete();
    DB::table('parcels')->where('booking_id', $booking->id)->delete();
    DB::table('bookings')->where('id', $booking->id)->delete();
});

it('refuses Phase 1 rollback when genuine records would be lost', function () {
    $credential = BookingCredential::factory()->create();
    $migrationPath = glob(database_path('migrations/*_add_phase_one_payment_foundations.php'))[0] ?? null;
    expect($migrationPath)->not->toBeNull();
    $migration = require $migrationPath;

    expect(fn () => $migration->down())
        ->toThrow(RuntimeException::class, 'Cannot roll back Phase 1 while genuine records exist in booking_credentials');

    expect(BookingCredential::find($credential->id))->not->toBeNull()
        ->and(Schema::hasTable('payment_obligations'))->toBeTrue();

    $credential->delete();
});
