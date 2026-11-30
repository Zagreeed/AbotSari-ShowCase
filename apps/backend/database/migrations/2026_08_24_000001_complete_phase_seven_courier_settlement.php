<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courier_settlements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('parcel_id')->unique()->constrained()->restrictOnDelete();
            $table->string('status', 32);
            $table->string('funding_source', 32);
            $table->decimal('expected_cod_amount', 12, 2)->nullable();
            $table->decimal('actual_cod_amount', 12, 2)->nullable();
            $table->decimal('effective_cod_amount', 12, 2)->nullable();
            $table->char('currency', 3)->default('PHP');
            $table->foreignId('approved_adjustment_id')->nullable()->constrained('payment_adjustments')->restrictOnDelete();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('refused_at')->nullable();
            $table->timestamp('reversed_at')->nullable();
            $table->timestamp('recovered_at')->nullable();
            $table->unsignedInteger('lock_version')->default(0);
            $table->timestamps();
            $table->index(['status', 'updated_at']);
        });

        Schema::create('courier_settlement_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('courier_settlement_id')->constrained()->restrictOnDelete();
            $table->string('event_type', 32);
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->text('reason')->nullable();
            $table->foreignId('private_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->timestamp('occurred_at')->useCurrent();
            $table->timestamps();
            $table->index(['courier_settlement_id', 'occurred_at', 'id'], 'courier_settlement_event_chronology');
        });

        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->foreignId('courier_settlement_id')->nullable()->after('payment_adjustment_id')->constrained()->restrictOnDelete();
            $table->index(['courier_settlement_id', 'direction', 'due_stage'], 'obligation_settlement_direction_stage');
        });
        Schema::table('payment_disputes', function (Blueprint $table): void {
            $table->foreignId('courier_settlement_id')->nullable()->after('payment_adjustment_id')->constrained()->restrictOnDelete();
            $table->index(['courier_settlement_id', 'status', 'affected_transition'], 'dispute_settlement_status_transition');
        });
        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->timestamp('cancelled_at')->nullable()->after('defaulted_at');
        });

    }

    public function down(): void
    {
        $settlementActivity = DB::table('courier_settlements')->exists()
            || DB::table('courier_settlement_events')->exists();
        $linked = DB::table('payment_obligations')->whereNotNull('courier_settlement_id')->exists()
            || DB::table('payment_disputes')->whereNotNull('courier_settlement_id')->exists();
        $cancelled = DB::table('deferred_cod_records')->whereNotNull('cancelled_at')->orWhere('status', 'cancelled')->exists();
        if ($settlementActivity || $linked || $cancelled) {
            throw new RuntimeException('Cannot roll back Phase 7 after courier settlement activity has been recorded.');
        }

        Schema::table('payment_disputes', function (Blueprint $table): void {
            $table->dropIndex('dispute_settlement_status_transition');
            $table->dropConstrainedForeignId('courier_settlement_id');
        });
        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->dropIndex('obligation_settlement_direction_stage');
            $table->dropConstrainedForeignId('courier_settlement_id');
        });
        Schema::table('deferred_cod_records', fn (Blueprint $table) => $table->dropColumn('cancelled_at'));
        Schema::dropIfExists('courier_settlement_events');
        Schema::dropIfExists('courier_settlements');
    }
};
