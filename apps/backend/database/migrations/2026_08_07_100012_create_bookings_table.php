<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shopper_profile_id')->constrained()->restrictOnDelete();
            $table->foreignId('store_id')->constrained()->restrictOnDelete();
            $table->string('booking_type', 32);
            $table->string('status', 32)->default('pending');
            $table->decimal('service_fee', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('payment_method', 24);
            $table->string('payment_status', 32)->default('pending');
            $table->timestamp('scheduled_for')->nullable();
            $table->timestamp('response_deadline_at')->nullable()->index();
            $table->text('notes')->nullable();
            $table->string('accepted_terms_version', 100);
            $table->timestamp('terms_accepted_at');
            $table->text('decision_reason')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('activated_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('declined_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('expired_at')->nullable();
            $table->unsignedInteger('lock_version')->default(0);
            $table->uuid('client_request_id');
            $table->timestamps();
            $table->unique(['shopper_profile_id', 'client_request_id']);
            $table->index(['shopper_profile_id', 'status', 'created_at']);
            $table->index(['store_id', 'status', 'created_at']);
            $table->index(['store_id', 'booking_type', 'response_deadline_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
    }
};
