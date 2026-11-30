<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_owner_profile_id')->constrained()->restrictOnDelete();
            $table->string('name', 200);
            $table->text('address');
            $table->string('barangay', 100);
            $table->string('city', 100);
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->text('description')->nullable();
            $table->string('application_status', 32)->default('draft')->index();
            $table->string('listing_status', 32)->default('inactive')->index();
            $table->foreignId('reviewed_by_administrator_profile_id')->nullable()->constrained('administrator_profiles')->nullOnDelete();
            $table->text('review_reason')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['store_owner_profile_id', 'application_status']);
            $table->index(['city', 'barangay']);
            $table->index(['latitude', 'longitude']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stores');
    }
};
