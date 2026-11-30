<?php

use App\Enums\CourierSettlementEventType;
use App\Enums\CourierSettlementFundingSource;
use App\Enums\CourierSettlementStatus;
use App\Enums\ParcelStatus;
use App\Models\CourierSettlement;
use App\Models\CourierSettlementEvent;
use App\Models\Parcel;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(DatabaseMigrations::class);

function phaseSevenMigrationCleanup(): void
{
    DB::table('courier_settlement_events')->delete();
    DB::table('courier_settlements')->delete();
    DB::table('parcels')->where('is_cod', true)->update([
        'cod_funding_mode' => 'legacy_unspecified', 'digital_payment_provider' => null,
        'digital_cod_amount' => null, 'cash_cod_amount' => null, 'cod_conversion_rate' => null,
        'cod_conversion_fee' => null, 'digital_expected_total' => null, 'cash_expected_total' => null,
    ]);
    DB::table('parcels')->where('is_cod', false)->update([
        'cod_funding_mode' => 'none', 'digital_payment_provider' => null,
        'digital_cod_amount' => '0.00', 'cash_cod_amount' => '0.00', 'cod_conversion_rate' => '0.00',
        'cod_conversion_fee' => '0.00', 'digital_expected_total' => '0.00', 'cash_expected_total' => '0.00',
    ]);
}

it('keeps the phase seven schema migration independent from legacy backfill', function (): void {
    $parcel = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $schemaMigration = require glob(database_path('migrations/*_complete_phase_seven_courier_settlement.php'))[0];

    expect(Schema::hasTable('courier_settlements'))->toBeTrue()
        ->and(CourierSettlement::query()->where('parcel_id', $parcel->id)->exists())->toBeFalse();

    $schemaMigration->down();
    expect(Schema::hasTable('courier_settlements'))->toBeFalse();
    $schemaMigration->up();
    expect(CourierSettlement::query()->where('parcel_id', $parcel->id)->exists())->toBeFalse();
    phaseSevenMigrationCleanup();
});

it('backfills explicit grandfather evidence only for received or claimed COD parcels', function (): void {
    $received = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $claimed = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Claimed, 'received_at' => now(), 'claimed_at' => now()]);
    $pending = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Pending]);
    $expired = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Expired, 'expired_at' => now()]);
    $nonCod = Parcel::factory()->create(['is_cod' => false, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $migration = require glob(database_path('migrations/*_backfill_phase_seven_courier_settlements.php'))[0];
    $migration->up();

    expect(CourierSettlement::query()->pluck('parcel_id')->sort()->values()->all())->toBe([$received->id, $claimed->id])
        ->and(CourierSettlement::query()->where('status', CourierSettlementStatus::LegacyGrandfathered)->count())->toBe(2)
        ->and(CourierSettlementEvent::query()->where('event_type', CourierSettlementEventType::LegacyGrandfathered)->count())->toBe(2)
        ->and(CourierSettlement::query()->whereIn('parcel_id', [$pending->id, $expired->id, $nonCod->id])->exists())->toBeFalse();
    phaseSevenMigrationCleanup();
});

it('rolls back only synthetic legacy grandfather records', function (): void {
    $legacyParcel = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $genuineParcel = Parcel::factory()->create(['is_cod' => true, 'status' => ParcelStatus::Pending]);
    $genuine = CourierSettlement::query()->create([
        'parcel_id' => $genuineParcel->id,
        'status' => CourierSettlementStatus::Paid,
        'funding_source' => CourierSettlementFundingSource::PrefundedCash,
        'expected_cod_amount' => '100.00',
        'actual_cod_amount' => '100.00',
        'effective_cod_amount' => '100.00',
        'paid_at' => now(),
    ]);
    $migration = require glob(database_path('migrations/*_backfill_phase_seven_courier_settlements.php'))[0];

    $migration->up();
    expect(CourierSettlement::query()->where('parcel_id', $legacyParcel->id)->exists())->toBeTrue();

    $migration->down();
    expect(CourierSettlement::query()->where('parcel_id', $legacyParcel->id)->exists())->toBeFalse()
        ->and(CourierSettlement::query()->whereKey($genuine->id)->exists())->toBeTrue();
    phaseSevenMigrationCleanup();
});

it('makes settlement events append-only', function (): void {
    $settlement = CourierSettlement::query()->create([
        'parcel_id' => Parcel::factory()->create(['is_cod' => true])->id,
        'status' => CourierSettlementStatus::Paid,
        'funding_source' => CourierSettlementFundingSource::PrefundedCash,
        'expected_cod_amount' => '100.00', 'actual_cod_amount' => '100.00', 'effective_cod_amount' => '100.00',
    ]);
    $event = $settlement->events()->create(['event_type' => CourierSettlementEventType::PaymentConfirmed, 'occurred_at' => now()]);

    expect(fn () => $event->update(['reason' => 'changed']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $event->delete())->toThrow(LogicException::class, 'append-only');
    phaseSevenMigrationCleanup();
});

it('refuses rollback after genuine phase seven activity', function (): void {
    $settlement = CourierSettlement::query()->create([
        'parcel_id' => Parcel::factory()->create(['is_cod' => true])->id,
        'status' => CourierSettlementStatus::Refused,
        'funding_source' => CourierSettlementFundingSource::PrefundedCash,
        'expected_cod_amount' => '100.00', 'refused_at' => now(),
    ]);
    $migration = require glob(database_path('migrations/*_complete_phase_seven_courier_settlement.php'))[0];

    expect(fn () => $migration->down())->toThrow(RuntimeException::class, 'Cannot roll back Phase 7');
    expect(Schema::hasTable('courier_settlements'))->toBeTrue();

    DB::table('courier_settlement_events')->where('courier_settlement_id', $settlement->id)->delete();
    DB::table('courier_settlements')->where('id', $settlement->id)->delete();
    phaseSevenMigrationCleanup();
});
