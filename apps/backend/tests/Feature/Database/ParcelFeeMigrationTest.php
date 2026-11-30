<?php

use App\Models\Booking;
use App\Models\Parcel;
use App\Models\Store;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(DatabaseMigrations::class);

function parcelFeeMigration(): object
{
    return require glob(database_path('migrations/*_replace_store_service_fee_with_parcel_fees.php'))[0];
}

it('backfills per-parcel fees from the legacy base fee into the launch policy ranges', function () {
    $stores = Store::factory()->count(5)->create();
    $booking = Booking::factory()->for($stores[0])->create(['service_fee' => '37.50']);
    $parcel = Parcel::factory()->for($booking)->create(['allocated_fee' => '37.50', 'is_base_fee' => true]);
    $migration = parcelFeeMigration();
    $migration->down();

    // service_fee => expected [small, medium] under v1 (small 20-40, medium 30-60).
    $cases = [['15.00', '20.00', '30.00'], ['19.99', '20.00', '30.00'], ['25.00', '25.00', '30.00'], ['45.00', '40.00', '45.00'], ['50.00', '40.00', '50.00']];
    foreach ($cases as $index => [$base]) {
        DB::table('store_settings')->where('store_id', $stores[$index]->id)->update(['service_fee' => $base]);
    }
    // One store has both rate features enabled above the policy maximums, one has them disabled.
    DB::table('store_settings')->where('store_id', $stores[1]->id)->update([
        'digital_cod_prefunding_enabled' => true, 'cod_conversion_enabled' => true, 'cod_conversion_rate' => '7.00',
        'deferred_cod_enabled' => true, 'deferred_cod_premium_rate' => '6.00',
    ]);
    DB::table('store_settings')->where('store_id', $stores[2]->id)->update(['cod_conversion_rate' => '7.00', 'deferred_cod_premium_rate' => '6.00']);
    DB::table('audit_logs')->delete();

    $migration->up();

    foreach ($cases as $index => [$base, $small, $medium]) {
        $row = DB::table('store_settings')->where('store_id', $stores[$index]->id)->first();
        expect([(float) $row->small_parcel_fee, (float) $row->medium_parcel_fee])->toBe([(float) $small, (float) $medium], "service_fee {$base}")
            ->and((float) $row->medium_parcel_fee)->toBeGreaterThanOrEqual((float) $row->small_parcel_fee);
    }
    $enabled = DB::table('store_settings')->where('store_id', $stores[1]->id)->first();
    $disabled = DB::table('store_settings')->where('store_id', $stores[2]->id)->first();
    expect((float) $enabled->cod_conversion_rate)->toBe(5.0)
        ->and((float) $enabled->deferred_cod_premium_rate)->toBe(5.0)
        ->and((float) $disabled->cod_conversion_rate)->toBe(7.0)
        ->and(Schema::hasColumns('store_settings', ['service_fee', 'additional_small_parcel_fee', 'additional_medium_parcel_fee']))->toBeFalse();

    // Every one of these stores changed (the medium fee alone moves off the old base), and the
    // audit row carries the policy version and both sides.
    $audit = DB::table('audit_logs')->where('action', 'store.settings.migrated_to_parcel_fees')->where('subject_id', $stores[3]->id)->sole();
    $metadata = json_decode($audit->metadata, true);
    expect(DB::table('audit_logs')->where('action', 'store.settings.migrated_to_parcel_fees')->count())->toBe(5)
        ->and($audit->actor_user_id)->toBeNull()
        ->and($metadata['policy_version'])->toBe(1)
        ->and($metadata['before']['service_fee'])->toBe('45.00')
        ->and($metadata['after']['small_parcel_fee'])->toBe('40.00');

    // Historical snapshots are untouched.
    expect((float) DB::table('parcels')->where('id', $parcel->id)->value('allocated_fee'))->toBe(37.5)
        ->and((bool) DB::table('parcels')->where('id', $parcel->id)->value('is_base_fee'))->toBeTrue()
        ->and((float) DB::table('bookings')->where('id', $booking->id)->value('service_fee'))->toBe(37.5);

    // DatabaseMigrations rolls every migration back afterwards; Phase 1 refuses while COD
    // funding is configured, so leave the rows as that rollback expects them.
    DB::table('store_settings')->update([
        'digital_cod_prefunding_enabled' => false, 'cod_conversion_enabled' => false, 'cod_conversion_rate' => 0,
        'deferred_cod_enabled' => false, 'deferred_cod_premium_rate' => 0,
    ]);
});

it('audits only stores whose values change', function () {
    $store = Store::factory()->create();
    $migration = parcelFeeMigration();
    $migration->down();
    // A 30.00 base maps to small 30.00 and medium 30.00: nothing moves.
    DB::table('store_settings')->where('store_id', $store->id)->update(['service_fee' => '30.00']);
    DB::table('audit_logs')->delete();

    $migration->up();

    expect(DB::table('audit_logs')->where('action', 'store.settings.migrated_to_parcel_fees')->count())->toBe(0);
});

it('rolls back to the base-fee columns with the original add-on derivation', function () {
    $store = Store::factory()->create();
    DB::table('store_settings')->where('store_id', $store->id)->update(['small_parcel_fee' => '25.00', 'medium_parcel_fee' => '35.00']);

    parcelFeeMigration()->down();

    $row = DB::table('store_settings')->where('store_id', $store->id)->first();
    expect(Schema::hasColumns('store_settings', ['small_parcel_fee', 'medium_parcel_fee']))->toBeFalse()
        ->and([(float) $row->service_fee, (float) $row->additional_small_parcel_fee, (float) $row->additional_medium_parcel_fee])
        ->toBe([25.0, 12.5, 18.75]);

    parcelFeeMigration()->up();
});
