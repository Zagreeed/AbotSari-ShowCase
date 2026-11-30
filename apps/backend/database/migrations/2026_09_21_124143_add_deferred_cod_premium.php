<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Deferred COD asks a store to release its own physical cash to the courier and wait for the
 * shopper to claim. The premium is that risk priced as its own claim-stage obligation: it applies
 * whichever way the shopper reimburses, unlike the conversion fee, which only prices the store's
 * wallet liquidity on a digital reimbursement.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('deferred_cod_premium_rate', 5, 2)->default(0)->after('max_deferred_cod_amount');
        });

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->decimal('premium_rate_snapshot', 5, 2)->nullable()->after('conversion_rate_snapshot');
            $table->decimal('premium_fee', 12, 2)->nullable()->after('premium_rate_snapshot');
        });
    }

    public function down(): void
    {
        $hasPremiumObligations = DB::table('payment_obligations')->where('obligation_type', 'deferred_cod_premium')->exists();
        $hasPremiumSnapshots = DB::table('deferred_cod_records')->where('premium_fee', '>', 0)->exists();

        if ($hasPremiumObligations || $hasPremiumSnapshots) {
            throw new RuntimeException('Cannot roll back the Deferred-COD premium after premium evidence has been recorded.');
        }

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->dropColumn(['premium_rate_snapshot', 'premium_fee']);
        });

        Schema::table('store_settings', function (Blueprint $table): void {
            $table->dropColumn('deferred_cod_premium_rate');
        });
    }
};
