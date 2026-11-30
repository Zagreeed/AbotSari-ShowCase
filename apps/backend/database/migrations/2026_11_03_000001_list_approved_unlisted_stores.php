<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Approval now lists a store. Stores approved before that change were left unlisted with no
 * listing decision ever made; list them. A store with any listing history was set by an
 * administrator on purpose and is left alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('stores')
            ->where('application_status', 'approved')
            ->where('listing_status', 'inactive')
            ->whereNotExists(fn ($history) => $history->from('store_status_histories')
                ->whereColumn('store_status_histories.store_id', 'stores.id')
                ->where('status_type', 'listing'))
            ->update(['listing_status' => 'active', 'updated_at' => now()]);
    }

    public function down(): void {}
};
