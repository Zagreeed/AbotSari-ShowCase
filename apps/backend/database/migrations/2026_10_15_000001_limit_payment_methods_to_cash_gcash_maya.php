<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Payment methods are Cash, GCash and Maya only. A store's extra wallet rows are dropped (a
 * disabled row would still fail the enum cast). Money already recorded under a dropped wallet
 * cannot be rewritten, so the migration refuses to run until someone settles it by hand.
 */
return new class extends Migration
{
    private const DROPPED = ['shopeepay', 'grabpay', 'gotyme', 'coins_ph'];

    public function up(): void
    {
        $columns = [
            'bookings' => 'payment_method',
            'payment_references' => 'payment_method',
            'payment_obligations' => 'payment_method',
            'parcels' => 'digital_payment_provider',
            'payment_receiver_snapshots' => 'provider',
            'deferred_cod_records' => 'reimbursement_method',
            'confirmed_payment_reference_claims' => 'provider',
        ];
        foreach ($columns as $table => $column) {
            if (DB::table($table)->whereIn($column, self::DROPPED)->exists()) {
                throw new RuntimeException("{$table}.{$column} still records a dropped wallet (".implode(', ', self::DROPPED).'). Settle those rows before migrating.');
            }
        }

        DB::table('store_payment_methods')->whereIn('method', self::DROPPED)->delete();
    }

    public function down(): void
    {
        // The dropped rows held encrypted account details that cannot be restored.
    }
};
