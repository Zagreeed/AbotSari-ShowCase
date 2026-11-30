<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The PSGC province (NCR: district), city or town, and barangay a store's pin falls in, for the console's map drill. */
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->string('province_code', 12)->nullable()->after('region_code')->index();
            $table->string('city_code', 12)->nullable()->after('province_code')->index();
            $table->string('barangay_code', 12)->nullable()->after('city_code')->index();
        });

        // Stores saved before these columns get placed from the pins they already have.
        Artisan::call('stores:locate', ['--all' => true]);
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->dropIndex(['province_code']);
            $table->dropIndex(['city_code']);
            $table->dropIndex(['barangay_code']);
            $table->dropColumn(['province_code', 'city_code', 'barangay_code']);
        });
    }
};
