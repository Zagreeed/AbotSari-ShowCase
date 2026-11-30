<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_references', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('deferred_cod_record_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('store_credit_purchase_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('purpose', 40);
            $table->foreignId('submitted_by_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('verified_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('payment_method', 24);
            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('external_reference', 150)->nullable();
            $table->foreignId('proof_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->string('status', 32)->default('submitted')->index();
            $table->text('rejection_reason')->nullable();
            $table->timestamp('submitted_at')->useCurrent();
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('rejected_at')->nullable();
            $table->timestamps();
            $table->index(['payment_method', 'external_reference']);
            $table->index(['booking_id', 'purpose', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_references');
    }
};
