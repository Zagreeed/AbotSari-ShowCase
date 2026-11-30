<?php

use App\Models\Store;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

it('uses portable names for long foreign-key identifiers', function () {
    $migration = file_get_contents(database_path('migrations/2026_08_07_100011_create_store_credit_purchases_table.php'));

    expect($migration)->toContain("indexName: 'store_credit_purchases_confirmer_fk'")
        ->and(strlen('store_credit_purchases_confirmer_fk'))->toBeLessThanOrEqual(64);
});

it('uses an alter-compatible virtual generated column for current-store uniqueness', function () {
    $migration = file_get_contents(database_path('migrations/2026_08_11_000001_enforce_one_current_store_per_owner.php'));

    expect($migration)->toContain("->virtualAs('CASE WHEN deleted_at IS NULL THEN store_owner_profile_id ELSE NULL END')")
        ->not->toContain('->storedAs(');
});

it('uses portable names for long composite payment indexes', function () {
    $foundation = file_get_contents(database_path('migrations/2026_08_17_130942_add_phase_one_payment_foundations.php'));
    $verification = file_get_contents(database_path('migrations/2026_08_22_000001_extend_manual_payment_verification.php'));
    $names = [
        'payment_allocations_reference_obligation_unique',
        'allocation_intents_reference_obligation_unique',
        'allocation_intents_obligation_created_index',
        'adjustment_evidence_adjustment_submitted_index',
    ];

    foreach ($names as $name) {
        expect($foundation.$verification)->toContain($name)
            ->and(strlen($name))->toBeLessThanOrEqual(64);
    }
});

it('creates the complete AbotSari domain schema', function () {
    $tables = [
        'shopper_profiles',
        'store_owner_profiles',
        'administrator_profiles',
        'private_files',
        'devices',
        'stores',
        'store_operating_hours',
        'store_settings',
        'store_payment_methods',
        'store_documents',
        'store_status_histories',
        'credit_plans',
        'store_credit_purchases',
        'bookings',
        'parcels',
        'deferred_cod_records',
        'payment_references',
        'booking_credentials',
        'payment_receiver_snapshots',
        'payment_obligations',
        'payment_allocations',
        'payment_adjustments',
        'payment_disputes',
        'store_credit_ledger_entries',
        'claim_credentials',
        'claim_verifications',
        'booking_events',
        'notifications',
        'notification_deliveries',
        'outbox_events',
        'ratings',
        'audit_logs',
        'idempotency_keys',
        'email_verification_codes',
    ];

    foreach ($tables as $table) {
        expect(Schema::hasTable($table))->toBeTrue("Missing table: {$table}");
    }
});

it('extends users as the unified authenticatable account', function () {
    expect(Schema::getColumnListing('users'))->toContain(
        'role',
        'first_name',
        'last_name',
        'mobile_number',
        'mobile_verified_at',
        'is_active',
        'deactivated_at',
        'deleted_at',
    );
    expect(Schema::getColumnListing('devices'))->toContain('personal_access_token_id');
});

it('captures the core store booking custody and credit invariants', function () {
    expect(Schema::getColumnListing('stores'))->toContain(
        'store_owner_profile_id',
        'application_status',
        'listing_status',
        'latitude',
        'longitude',
    );

    expect(Schema::getColumnListing('bookings'))->toContain(
        'shopper_profile_id',
        'store_id',
        'booking_type',
        'status',
        'service_fee',
        'response_deadline_at',
        'payment_workflow_version',
        'payment_due_at',
        'payment_correction_due_at',
        'payment_review_paused_at',
        'payment_review_reference_id',
        'store_terms_version_snapshot',
        'store_terms_snapshot',
        'client_request_id',
    );

    expect(Schema::getColumnListing('parcels'))->toContain(
        'booking_id',
        'position',
        'content_category',
        'expected_from',
        'expected_until',
        'reservation_expires_at',
        'expired_at',
        'allocated_fee',
        'is_base_fee',
        'cod_funding_mode',
        'digital_payment_provider',
        'digital_cod_amount',
        'cash_cod_amount',
        'cod_conversion_rate',
        'cod_conversion_fee',
        'digital_expected_total',
        'cash_expected_total',
    );

    expect(Schema::getColumnListing('store_settings'))->toContain(
        'current_parcel_count',
        'reserved_parcel_count',
        'max_parcel_capacity',
        'small_parcel_fee',
        'medium_parcel_fee',
        'digital_cod_prefunding_enabled',
        'cod_conversion_enabled',
        'cod_conversion_rate',
        'max_digital_cod_amount',
        'mixed_cod_funding_enabled',
    );

    expect(Schema::getColumnListing('claim_credentials'))->toContain(
        'parcel_id',
        'token_hash',
        'encrypted_payload',
        'generation',
        'expires_at',
        'invalidated_at',
    );

    expect(Schema::getColumnListing('claim_verifications'))->toContain('parcel_id', 'expires_at')
        ->and(Schema::getColumnListing('outbox_events'))->toContain('deduplication_key');

    expect(Schema::getColumnListing('store_credit_ledger_entries'))->toContain(
        'store_id',
        'store_credit_purchase_id',
        'booking_id',
        'parcel_id',
        'delta',
        'source_key',
    );
});

it('enforces one-to-one and idempotency uniqueness in the database', function () {
    $userId = DB::table('users')->insertGetId([
        'role' => 'shopper',
        'first_name' => 'Test',
        'last_name' => 'Shopper',
        'email' => 'shopper@example.test',
        'password' => 'hashed',
        'is_active' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    DB::table('shopper_profiles')->insert(['user_id' => $userId, 'created_at' => now(), 'updated_at' => now()]);

    expect(fn () => DB::table('shopper_profiles')->insert([
        'user_id' => $userId,
        'created_at' => now(),
        'updated_at' => now(),
    ]))->toThrow(QueryException::class);

    DB::table('idempotency_keys')->insert([
        'user_id' => $userId,
        'scope' => 'booking.create',
        'key' => 'same-request',
        'request_hash' => str_repeat('a', 64),
        'status' => 'processing',
        'expires_at' => now()->addHour(),
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    expect(fn () => DB::table('idempotency_keys')->insert([
        'user_id' => $userId,
        'scope' => 'booking.create',
        'key' => 'same-request',
        'request_hash' => str_repeat('b', 64),
        'status' => 'processing',
        'expires_at' => now()->addHour(),
        'created_at' => now(),
        'updated_at' => now(),
    ]))->toThrow(QueryException::class);
});

it('allows many deleted stores but only one current store per owner', function () {
    $owner = User::factory()->storeOwner()->create();
    $profile = $owner->storeOwnerProfile()->create();
    $deleted = Store::factory()->create(['store_owner_profile_id' => $profile->id]);
    $deleted->delete();

    $current = Store::factory()->create(['store_owner_profile_id' => $profile->id]);
    expect(fn () => Store::factory()->create(['store_owner_profile_id' => $profile->id]))
        ->toThrow(QueryException::class);

    $current->delete();
    expect(Store::factory()->create(['store_owner_profile_id' => $profile->id]))->toBeInstanceOf(Store::class);
});
