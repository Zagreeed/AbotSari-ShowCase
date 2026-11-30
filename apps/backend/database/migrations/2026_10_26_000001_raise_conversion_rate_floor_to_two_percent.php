<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Prepay COD online charges at least 2%. A database still on a policy below that floor gets a new
 * policy version (the policy is append-only), and stores charging less move up to it, the same
 * clamp an Administrator's policy save applies. A fresh database is seeded at 2% and skips this.
 *
 * ponytail: owners are not notified here, unlike an Administrator save; notify them if this ever
 * moves a live store.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            $current = DB::table('pricing_policies')->orderByDesc('version')->lockForUpdate()->first();
            if (! $current || (float) $current->conversion_rate_min >= 2) {
                return;
            }

            $adjusted = DB::table('store_settings')
                ->where('digital_cod_prefunding_enabled', true)->where('cod_conversion_enabled', true)->where('cod_conversion_rate', '<', 2)
                ->update(['cod_conversion_rate' => '2.00', 'lock_version' => DB::raw('lock_version + 1')]);

            DB::table('pricing_policies')->insert([
                ...collect((array) $current)->except(['id', 'actor_user_id', 'created_at'])->all(),
                'version' => $current->version + 1,
                'conversion_rate_min' => '2.00',
                'conversion_rate_max' => max(2, (float) $current->conversion_rate_max),
                'conversion_rate_default' => max(2, (float) $current->conversion_rate_default),
                'reason' => 'Prepay COD online charges a conversion fee of at least 2%.',
                'actor_user_id' => null,
                'stores_adjusted' => $adjusted,
                'created_at' => now(),
            ]);
        });
    }

    public function down(): void
    {
        // Policy versions are append-only history; the floor version stays.
    }
};
