<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('store_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->unique()->constrained()->cascadeOnDelete();
            $table->decimal('service_fee', 12, 2)->default(15);
            $table->unsignedInteger('max_parcel_capacity')->default(5);
            $table->unsignedInteger('current_parcel_count')->default(0);
            $table->boolean('deferred_cod_enabled')->default(false);
            $table->decimal('max_deferred_cod_amount', 12, 2)->default(0);
            $table->unsignedInteger('lock_version')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('store_settings');
    }
};
