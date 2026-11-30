<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A store reaches shoppers only once its owner opens it from setup. */
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->timestamp('setup_completed_at')->nullable()->after('reviewed_at');
        });

        // Stores already in use stay as they are: an open pickup day is what setup asked for, and a
        // store with bookings must still be able to accept the ones shoppers already sent.
        DB::table('stores')
            ->whereExists(fn ($hours) => $hours->select(DB::raw(1))
                ->from('store_operating_hours')
                ->whereColumn('store_operating_hours.store_id', 'stores.id')
                ->where('store_operating_hours.is_closed', false))
            ->orWhereExists(fn ($bookings) => $bookings->select(DB::raw(1))
                ->from('bookings')
                ->whereColumn('bookings.store_id', 'stores.id'))
            ->update(['setup_completed_at' => now()]);
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->dropColumn('setup_completed_at');
        });
    }
};
