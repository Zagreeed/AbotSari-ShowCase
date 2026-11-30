<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (in_array(DB::getDriverName(), ['pgsql', 'sqlite'], true)) {
            DB::statement('CREATE UNIQUE INDEX stores_current_owner_unique ON stores (store_owner_profile_id) WHERE deleted_at IS NULL');

            return;
        }

        Schema::table('stores', function (Blueprint $table): void {
            $table->unsignedBigInteger('current_store_owner_profile_id')
                ->virtualAs('CASE WHEN deleted_at IS NULL THEN store_owner_profile_id ELSE NULL END');
            $table->unique('current_store_owner_profile_id', 'stores_current_owner_unique');
        });
    }

    public function down(): void
    {
        if (in_array(DB::getDriverName(), ['pgsql', 'sqlite'], true)) {
            DB::statement('DROP INDEX IF EXISTS stores_current_owner_unique');

            return;
        }

        Schema::table('stores', function (Blueprint $table): void {
            $table->dropUnique('stores_current_owner_unique');
            $table->dropColumn('current_store_owner_profile_id');
        });
    }
};
