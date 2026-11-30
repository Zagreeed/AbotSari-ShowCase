<?php

use Carbon\CarbonImmutable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds the shopper-declared content category and replaces the single Pre-Scheduled instant
 * (`scheduled_for`) with the courier's estimated arrival window as two Philippine calendar dates.
 * Existing rows get a one-day window on the Philippine date of their old instant. The backfill
 * runs in PHP so SQLite, MySQL and TiDB derive the same date.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('parcels', function (Blueprint $table): void {
            $table->string('content_category', 40)->nullable()->after('size_category');
            $table->date('expected_from')->nullable()->after('scheduled_for');
            $table->date('expected_until')->nullable()->after('expected_from');
        });

        DB::table('parcels')->whereNotNull('scheduled_for')->orderBy('id')->each(function (object $parcel): void {
            $date = CarbonImmutable::parse($parcel->scheduled_for, 'UTC')->setTimezone('Asia/Manila')->toDateString();
            DB::table('parcels')->where('id', $parcel->id)->update(['expected_from' => $date, 'expected_until' => $date]);
        });

        Schema::table('parcels', fn (Blueprint $table) => $table->dropColumn('scheduled_for'));
    }

    /** Lossy: the window collapses to noon Philippine time on its first date. */
    public function down(): void
    {
        Schema::table('parcels', fn (Blueprint $table) => $table->timestamp('scheduled_for')->nullable()->after('status'));

        DB::table('parcels')->whereNotNull('expected_from')->orderBy('id')->each(function (object $parcel): void {
            $instant = CarbonImmutable::parse(substr((string) $parcel->expected_from, 0, 10).' 12:00:00', 'Asia/Manila')->utc();
            DB::table('parcels')->where('id', $parcel->id)->update(['scheduled_for' => $instant]);
        });

        // One column per statement keeps older TiDB (no multi-schema change) happy.
        foreach (['content_category', 'expected_from', 'expected_until'] as $column) {
            Schema::table('parcels', fn (Blueprint $table) => $table->dropColumn($column));
        }
    }
};
