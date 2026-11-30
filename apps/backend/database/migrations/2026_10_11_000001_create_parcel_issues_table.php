<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parcel_issues', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('parcel_id')->constrained()->restrictOnDelete();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->foreignId('store_id')->constrained()->restrictOnDelete();
            $table->foreignId('reported_by_user_id')->constrained('users')->restrictOnDelete();
            $table->string('type', 40);
            $table->string('presented_reference', 100)->nullable();
            $table->text('details');
            $table->foreignId('evidence_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->timestamps();
            $table->index(['store_id', 'created_at']);
            $table->index(['parcel_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parcel_issues');
    }
};
