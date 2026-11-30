<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\DeferredCodStatus;
use App\Enums\PaymentMethod;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentReceiverSnapshot;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(DatabaseMigrations::class);

it('backfills only trustworthy workflow-v2 acceptance terms without synthesizing receivers', function (): void {
    $booking = Booking::factory()->create([
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 2,
        'accepted_at' => now(),
        'currency' => 'PHP',
        'store_terms_snapshot' => [
            'cod_conversion_enabled' => true,
            'cod_conversion_rate' => '2.00',
        ],
    ]);
    $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'is_cod' => true, 'cod_amount' => '800.00']);
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '800.00',
        'max_coverage' => '1000.00',
        'status' => DeferredCodStatus::PaidByStore,
        'accepted_at' => now(),
    ]);
    PaymentReceiverSnapshot::factory()->create(['booking_id' => $booking->id, 'provider' => PaymentMethod::Gcash]);
    $legacyBooking = Booking::factory()->create([
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 1,
        'accepted_at' => now(),
    ]);
    $legacyParcel = Parcel::factory()->create(['booking_id' => $legacyBooking->id, 'is_cod' => true, 'cod_amount' => '500.00']);
    $legacy = DeferredCodRecord::create([
        'parcel_id' => $legacyParcel->id,
        'cod_amount' => '500.00',
        'max_coverage' => '500.00',
        'status' => DeferredCodStatus::Reimbursed,
        'accepted_at' => now(),
        'reimbursed_at' => now(),
    ]);
    $migration = require glob(database_path('migrations/*_complete_phase_six_deferred_cod_reimbursement.php'))[0];

    $migration->down();
    expect(Schema::hasColumn('deferred_cod_records', 'digital_reimbursement_total'))->toBeFalse();
    $migration->up();

    expect(DB::table('deferred_cod_records')->where('id', $record->id)->value('currency'))->toBe('PHP')
        ->and((float) DB::table('deferred_cod_records')->where('id', $record->id)->value('conversion_rate_snapshot'))->toBe(2.0)
        ->and((float) DB::table('deferred_cod_records')->where('id', $record->id)->value('digital_conversion_fee'))->toBe(16.0)
        ->and((float) DB::table('deferred_cod_records')->where('id', $record->id)->value('digital_reimbursement_total'))->toBe(816.0)
        ->and(DB::table('deferred_cod_records')->where('id', $record->id)->value('status'))->toBe('paid_by_store')
        ->and(DB::table('deferred_cod_records')->where('id', $legacy->id)->value('currency'))->toBeNull()
        ->and(DB::table('deferred_cod_records')->where('id', $legacy->id)->value('status'))->toBe('reimbursed')
        ->and(DB::table('payment_receiver_snapshots')->where('booking_id', $booking->id)->count())->toBe(1)
        ->and(DB::table('payment_receiver_snapshots')->where('booking_id', $legacyBooking->id)->count())->toBe(0);

    DB::table('payment_receiver_snapshots')->whereIn('booking_id', [$booking->id, $legacyBooking->id])->delete();
    DB::table('deferred_cod_records')->whereIn('id', [$record->id, $legacy->id])->delete();
    DB::table('parcels')->whereIn('id', [$parcel->id, $legacyParcel->id])->delete();
    DB::table('bookings')->whereIn('id', [$booking->id, $legacyBooking->id])->delete();
});

it('keeps accepted snapshots and selected reimbursement methods immutable', function (): void {
    $parcel = Parcel::factory()->create();
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '800.00',
        'max_coverage' => '1000.00',
        'currency' => 'PHP',
        'conversion_enabled_snapshot' => true,
        'conversion_rate_snapshot' => '2.00',
        'digital_conversion_fee' => '16.00',
        'digital_reimbursement_total' => '816.00',
        'status' => DeferredCodStatus::PaidByStore,
        'accepted_at' => now(),
    ]);

    expect(fn () => $record->update(['conversion_rate_snapshot' => '5.00']))
        ->toThrow(LogicException::class, 'acceptance snapshots are immutable');

    $record->refresh();
    $record->update(['reimbursement_method' => PaymentMethod::Cash]);
    expect(fn () => $record->update(['reimbursement_method' => PaymentMethod::Gcash]))
        ->toThrow(LogicException::class, 'reimbursement method is immutable');

    DB::table('deferred_cod_records')->where('id', $record->id)->update(['reimbursement_method' => null]);
});

it('guards rollback after genuine phase-six reimbursement evidence exists', function (): void {
    $parcel = Parcel::factory()->create();
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '100.00',
        'max_coverage' => '100.00',
        'status' => DeferredCodStatus::PaidByStore,
        'reimbursement_method' => PaymentMethod::Cash,
    ]);
    $migration = require glob(database_path('migrations/*_complete_phase_six_deferred_cod_reimbursement.php'))[0];

    expect(fn () => $migration->down())
        ->toThrow(RuntimeException::class, 'Cannot roll back Phase 6');
    expect(Schema::hasColumn('deferred_cod_records', 'reimbursement_method'))->toBeTrue();

    DB::table('deferred_cod_records')->where('id', $record->id)->update(['reimbursement_method' => null]);
});
