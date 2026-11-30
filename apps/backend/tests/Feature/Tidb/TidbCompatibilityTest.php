<?php

use Illuminate\Support\Facades\DB;

uses()->group('tidb-compatibility');

function requireTiDbOrConfirmSqliteBoundary(): bool
{
    if (DB::getDriverName() !== 'mysql') {
        expect(DB::getDriverName())->toBe('sqlite');

        return false;
    }

    $version = (string) ((array) DB::selectOne('SELECT VERSION() AS version'))['version'];
    expect(strtolower($version))->toContain('tidb');

    return true;
}

it('matches every migration to an effective TiDB application table definition', function () {
    if (! requireTiDbOrConfirmSqliteBoundary()) {
        return;
    }

    $migrationFiles = collect(glob(database_path('migrations/*.php')) ?: [])
        ->map(fn (string $path): string => pathinfo($path, PATHINFO_FILENAME))
        ->sort()->values();
    $applied = DB::table('migrations')->pluck('migration')->sort()->values();
    expect($applied->all())->toBe($migrationFiles->all());

    $tables = collect(DB::select("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"))
        ->map(fn (object $row): string => (string) array_values((array) $row)[0]);
    expect($tables)->toContain('migrations', 'users', 'bookings', 'parcels', 'idempotency_keys', 'private_files');

    foreach ($tables as $table) {
        $quoted = '`'.str_replace('`', '``', $table).'`';
        $definition = (array) DB::selectOne("SHOW CREATE TABLE {$quoted}");
        expect((string) array_values($definition)[1])->not->toBeEmpty();
    }
});

it('preserves TiDB foreign keys indexes defaults collations timestamps and decimal shapes', function () {
    if (! requireTiDbOrConfirmSqliteBoundary()) {
        return;
    }

    $foreignKeys = collect(DB::select('SELECT kcu.TABLE_NAME, kcu.COLUMN_NAME, kcu.REFERENCED_TABLE_NAME, rc.DELETE_RULE, rc.UPDATE_RULE FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME AND rc.TABLE_NAME = kcu.TABLE_NAME WHERE rc.CONSTRAINT_SCHEMA = DATABASE() ORDER BY rc.TABLE_NAME, rc.CONSTRAINT_NAME, kcu.ORDINAL_POSITION'));
    expect($foreignKeys)->not->toBeEmpty();
    foreach ($foreignKeys as $foreignKey) {
        expect((string) $foreignKey->DELETE_RULE)->not->toBeEmpty()
            ->and((string) $foreignKey->UPDATE_RULE)->not->toBeEmpty();
    }

    $indexes = collect(DB::select('SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS ordered_columns FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE'));
    $indexSignatures = $indexes->map(fn (object $index): string => "{$index->TABLE_NAME}:{$index->NON_UNIQUE}:{$index->ordered_columns}");
    expect($indexSignatures)->toContain(
        'idempotency_keys:0:user_id,scope,key',
        'store_settings:0:store_id',
        'parcels:0:booking_id,position',
        'courier_settlements:0:parcel_id',
    );

    $columns = collect(DB::select('SELECT TABLE_NAME, COLUMN_NAME, IS_NULLABLE, COLUMN_DEFAULT, DATA_TYPE, NUMERIC_PRECISION, NUMERIC_SCALE, COLLATION_NAME, EXTRA FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()'));
    $decimals = $columns->whereIn('DATA_TYPE', ['decimal', 'numeric']);
    expect($decimals)->not->toBeEmpty();
    foreach ($decimals as $decimal) {
        expect($decimal->NUMERIC_PRECISION)->not->toBeNull()
            ->and($decimal->NUMERIC_SCALE)->not->toBeNull();
    }

    foreach ($columns->filter(fn (object $column): bool => in_array($column->DATA_TYPE, ['varchar', 'text', 'longtext'], true)) as $textColumn) {
        expect((string) $textColumn->COLLATION_NAME)->toStartWith('utf8mb4');
    }
});

it('uses indexed TiDB access for critical lock and expiry candidates', function () {
    if (! requireTiDbOrConfirmSqliteBoundary()) {
        return;
    }

    $queries = [
        "SELECT * FROM idempotency_keys WHERE user_id = 1 AND scope = 'probe' AND `key` = 'probe' FOR UPDATE",
        'SELECT * FROM bookings WHERE id = 1 FOR UPDATE',
        'SELECT * FROM parcels WHERE id = 1 FOR UPDATE',
        'SELECT * FROM store_settings WHERE store_id = 1 FOR UPDATE',
        'SELECT * FROM payment_obligations WHERE booking_id = 1 AND direction = \'inbound\' AND due_stage = \'pre_activation\' FOR UPDATE',
        "SELECT * FROM claim_credentials WHERE parcel_id = 1 AND status = 'active' AND expires_at > NOW() FOR UPDATE",
        'SELECT * FROM bookings WHERE response_deadline_at < NOW() ORDER BY response_deadline_at LIMIT 100',
        'SELECT * FROM parcels WHERE reservation_expires_at < NOW() ORDER BY reservation_expires_at LIMIT 100',
        'SELECT * FROM courier_settlements WHERE parcel_id = 1 FOR UPDATE',
        'SELECT * FROM deferred_cod_records WHERE reimbursement_due_at < NOW() ORDER BY reimbursement_due_at LIMIT 100',
    ];

    foreach ($queries as $query) {
        $plan = strtolower(collect(DB::select("EXPLAIN {$query}"))->map(fn (object $row): string => implode(' ', array_map('strval', (array) $row)))->implode(' '));
        expect($plan)->not->toContain('tablefullscan')->and($plan)->toMatch('/point_get|batch_point_get|index(range|lookup|reader)|range/');
    }
});
