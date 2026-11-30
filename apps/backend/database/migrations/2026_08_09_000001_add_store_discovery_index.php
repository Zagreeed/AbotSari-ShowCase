<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table): void {
            $table->index(
                ['application_status', 'listing_status', 'latitude', 'longitude'],
                'stores_discovery_status_coordinates_index',
            );
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table): void {
            $table->dropIndex('stores_discovery_status_coordinates_index');
        });
    }
};
