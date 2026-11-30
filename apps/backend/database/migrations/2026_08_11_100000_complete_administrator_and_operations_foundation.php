<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('administrator_login_challenges', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('code_hash');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at')->index();
            $table->timestamp('consumed_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('account_status_histories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('from_status', 32);
            $table->string('to_status', 32);
            $table->text('reason');
            $table->timestamp('occurred_at')->useCurrent();
            $table->index(['user_id', 'occurred_at']);
        });

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->timestamp('reimbursement_due_at')->nullable()->after('paid_by_store_at')->index();
            $table->text('default_reason')->nullable()->after('defaulted_at');
        });

        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->timestamp('processing_started_at')->nullable()->after('available_at')->index();
            $table->timestamp('dead_lettered_at')->nullable()->after('processed_at')->index();
            $table->text('last_error')->nullable()->after('dead_lettered_at');
        });

        Schema::create('operational_heartbeats', function (Blueprint $table): void {
            $table->string('name', 80)->primary();
            $table->timestamp('last_seen_at')->index();
            $table->json('metadata')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('operational_heartbeats');
        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->dropIndex(['processing_started_at']);
            $table->dropIndex(['dead_lettered_at']);
            $table->dropColumn(['processing_started_at', 'dead_lettered_at', 'last_error']);
        });
        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->dropIndex(['reimbursement_due_at']);
            $table->dropColumn(['reimbursement_due_at', 'default_reason']);
        });
        Schema::dropIfExists('account_status_histories');
        Schema::dropIfExists('administrator_login_challenges');
    }
};
