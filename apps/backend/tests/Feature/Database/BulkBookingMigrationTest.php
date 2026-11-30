<?php

use App\Models\Booking;
use App\Models\ClaimCredential;
use App\Models\ClaimVerification;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(DatabaseMigrations::class);

it('backfills legacy one-parcel ownership pricing and fee defaults through rollback and re-migration', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($store)->create(['service_fee' => '25.00']);
    $parcel = Parcel::factory()->for($booking)->create();
    $deferred = DeferredCodRecord::create(['parcel_id' => $parcel->id, 'cod_amount' => '100.00', 'max_coverage' => '500.00', 'status' => 'pending']);
    $credential = ClaimCredential::create([
        'parcel_id' => $parcel->id, 'token_hash' => hash('sha256', 'legacy-token'), 'generation' => 1,
        'status' => 'active', 'generated_at' => now(), 'expires_at' => now()->addMinutes(10),
    ]);
    $verification = ClaimVerification::create([
        'claim_credential_id' => $credential->id, 'parcel_id' => $parcel->id, 'store_id' => $store->id,
        'verified_by_store_owner_profile_id' => $store->owner->id, 'request_id' => fake()->uuid(),
        'result' => 'valid', 'verified_at' => now(), 'expires_at' => now()->addMinutes(2),
    ]);
    $ledger = StoreCreditLedgerEntry::create([
        'store_id' => $store->id, 'booking_id' => $booking->id, 'parcel_id' => $parcel->id,
        'entry_type' => 'parcel_debit', 'delta' => -1, 'source_key' => "parcel-receipt:{$parcel->id}", 'occurred_at' => now(),
    ]);
    $migrationPath = glob(database_path('migrations/*_enable_bulk_multi_parcel_bookings.php'))[0] ?? null;
    expect($migrationPath)->not->toBeNull();
    $migration = require $migrationPath;
    // Later migrations replaced these parcel and store columns, so peel them off first.
    $parcelWindow = require glob(database_path('migrations/*_add_content_category_and_expected_dates_to_parcels.php'))[0];
    $parcelWindow->down();
    $parcelFees = require glob(database_path('migrations/*_replace_store_service_fee_with_parcel_fees.php'))[0];
    $parcelFees->down();

    $migration->down();
    // The 19.99 legacy service fee yields a 14.99 medium add-on after subtracting 5.00.
    DB::table('store_settings')->where('store_id', $store->id)->update(['service_fee' => '19.99']);
    expect(Schema::getColumnListing('claim_credentials'))->toContain('booking_id')->not->toContain('parcel_id')
        ->and((int) DB::table('deferred_cod_records')->where('id', $deferred->id)->value('booking_id'))->toBe($booking->id)
        ->and((int) DB::table('claim_verifications')->where('id', $verification->id)->value('booking_id'))->toBe($booking->id)
        ->and(DB::table('store_credit_ledger_entries')->where('id', $ledger->id)->value('source_key'))->toBe("parcel-receipt:{$booking->id}");

    $migration->up();
    expect((float) DB::table('store_settings')->where('store_id', $store->id)->value('additional_small_parcel_fee'))->toBe(10.0)
        ->and((float) DB::table('store_settings')->where('store_id', $store->id)->value('additional_medium_parcel_fee'))->toBe(14.99)
        ->and((int) DB::table('parcels')->where('id', $parcel->id)->value('position'))->toBe(1)
        ->and((float) DB::table('parcels')->where('id', $parcel->id)->value('allocated_fee'))->toBe(25.0)
        ->and((bool) DB::table('parcels')->where('id', $parcel->id)->value('is_base_fee'))->toBeTrue()
        ->and((int) DB::table('claim_credentials')->where('id', $credential->id)->value('parcel_id'))->toBe($parcel->id)
        ->and((int) DB::table('deferred_cod_records')->where('id', $deferred->id)->value('parcel_id'))->toBe($parcel->id)
        ->and(DB::table('store_credit_ledger_entries')->where('id', $ledger->id)->value('source_key'))->toBe("parcel-receipt:{$parcel->id}");

    $parcelFees->up();
    $parcelWindow->up();
    expect(Schema::hasColumn('store_settings', 'service_fee'))->toBeFalse()
        ->and((bool) DB::table('parcels')->where('id', $parcel->id)->value('is_base_fee'))->toBeTrue()
        ->and(Schema::hasColumn('parcels', 'scheduled_for'))->toBeFalse()
        ->and(DB::table('parcels')->where('id', $parcel->id)->value('expected_until'))->not->toBeNull();
});

it('refuses to roll back bulk booking support while multi-parcel data exists', function () {
    $booking = Booking::factory()->create();
    Parcel::factory()->for($booking)->count(2)->sequence(
        ['position' => 1],
        ['position' => 2],
    )->create();
    $migrationPath = glob(database_path('migrations/*_enable_bulk_multi_parcel_bookings.php'))[0] ?? null;
    expect($migrationPath)->not->toBeNull();
    $migration = require $migrationPath;

    expect(fn () => $migration->down())
        ->toThrow(RuntimeException::class, 'Cannot roll back bulk multi-parcel bookings while bookings with multiple parcels exist');

    expect(Schema::hasColumn('parcels', 'position'))->toBeTrue()
        ->and(Schema::hasColumn('claim_credentials', 'parcel_id'))->toBeTrue();

    $booking->parcels()->where('position', 2)->delete();
});
