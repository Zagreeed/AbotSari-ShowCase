<?php

use App\Services\Geo\PsgcLocator;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The PSGC region a store's pin falls in, so the admin console can count stores per region. */
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->string('region_code', 12)->nullable()->after('longitude')->index();
        });

        // Stores saved before this column get placed from the coordinates they already have.
        $locator = new PsgcLocator;
        DB::table('stores')->select(['id', 'latitude', 'longitude'])->orderBy('id')->each(function ($store) use ($locator): void {
            DB::table('stores')->where('id', $store->id)->update(['region_code' => $locator->place((float) $store->latitude, (float) $store->longitude)['region_code']]);
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->dropIndex(['region_code']);
            $table->dropColumn('region_code');
        });
    }
};
