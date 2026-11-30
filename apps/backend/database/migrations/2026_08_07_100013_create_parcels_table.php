<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parcels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->unique()->constrained()->restrictOnDelete();
            $table->string('courier_name', 100)->nullable();
            $table->string('tracking_number', 100)->nullable()->index();
            $table->text('description')->nullable();
            $table->string('size_category', 24);
            $table->boolean('is_cod')->default(false);
            $table->decimal('cod_amount', 12, 2)->default(0);
            $table->foreignId('receipt_photo_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->string('status', 32)->default('pending')->index();
            $table->foreignId('received_by_store_owner_profile_id')->nullable()->constrained('store_owner_profiles')->nullOnDelete();
            $table->foreignId('released_by_store_owner_profile_id')->nullable()->constrained('store_owner_profiles')->nullOnDelete();
            $table->timestamp('received_at')->nullable();
            $table->timestamp('claimed_at')->nullable();
            $table->unsignedInteger('lock_version')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parcels');
    }
};
