<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deferred_cod_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->unique()->constrained()->restrictOnDelete();
            $table->decimal('cod_amount', 12, 2);
            $table->decimal('max_coverage', 12, 2);
            $table->string('status', 32)->default('pending')->index();
            $table->timestamp('requested_at')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('paid_by_store_at')->nullable();
            $table->timestamp('reimbursed_at')->nullable();
            $table->timestamp('defaulted_at')->nullable();
            $table->unsignedInteger('lock_version')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deferred_cod_records');
    }
};
