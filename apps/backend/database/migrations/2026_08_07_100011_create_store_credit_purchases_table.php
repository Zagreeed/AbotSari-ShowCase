<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('store_credit_purchases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained()->restrictOnDelete();
            $table->foreignId('credit_plan_id')->constrained()->restrictOnDelete();
            $table->string('plan_code', 50);
            $table->string('plan_name', 100);
            $table->unsignedInteger('parcel_credits');
            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('status', 32)->default('pending');
            $table->uuid('client_request_id');
            $table->foreignId('confirmed_by_administrator_profile_id')->nullable()
                ->constrained('administrator_profiles', indexName: 'store_credit_purchases_confirmer_fk')
                ->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->text('failure_reason')->nullable();
            $table->timestamps();
            $table->unique(['store_id', 'client_request_id']);
            $table->index(['store_id', 'status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('store_credit_purchases');
    }
};
