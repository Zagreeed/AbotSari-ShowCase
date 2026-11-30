<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('private_file_migration_runs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('source_driver', 64)->default('local');
            $table->string('target_driver', 64)->default('cloudinary');
            $table->string('status', 32)->default('staging');
            $table->json('selection')->nullable();
            $table->json('totals')->nullable();
            $table->timestamp('staged_at')->nullable();
            $table->timestamp('cutover_completed_at')->nullable();
            $table->timestamp('rollback_completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('private_file_migration_items', function (Blueprint $table): void {
            $table->id();
            $table->uuid('run_id');
            $table->foreignId('private_file_id')->nullable()->constrained('private_files')->nullOnDelete();
            $table->json('source_locator');
            $table->json('source_metadata')->nullable();
            $table->json('target_locator')->nullable();
            $table->json('target_metadata')->nullable();
            $table->unsignedBigInteger('expected_size')->nullable();
            $table->string('expected_checksum', 64)->nullable();
            $table->unsignedBigInteger('observed_size')->nullable();
            $table->string('observed_checksum', 64)->nullable();
            $table->string('status', 32)->default('planned');
            $table->unsignedInteger('attempts')->default(0);
            $table->string('error_code', 100)->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('cutover_at')->nullable();
            $table->timestamp('rollback_at')->nullable();
            $table->timestamps();
            $table->foreign('run_id')->references('id')->on('private_file_migration_runs')->cascadeOnDelete();
            $table->unique(['run_id', 'private_file_id']);
            $table->index(['run_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('private_file_migration_items');
        Schema::dropIfExists('private_file_migration_runs');
    }
};
