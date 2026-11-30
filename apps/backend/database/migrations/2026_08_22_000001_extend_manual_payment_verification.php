<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_references', function (Blueprint $table): void {
            $table->decimal('expected_amount', 12, 2)->default(0)->after('amount');
            $table->decimal('variance_amount', 12, 2)->default(0)->after('expected_amount');
        });

        DB::table('payment_references')->update([
            'expected_amount' => DB::raw('amount'),
            'variance_amount' => 0,
        ]);

        Schema::create('payment_allocation_intents', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_reference_id')->constrained()->restrictOnDelete();
            $table->foreignId('payment_obligation_id')->constrained()->restrictOnDelete();
            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->timestamps();
            $table->unique(['payment_reference_id', 'payment_obligation_id'], 'allocation_intents_reference_obligation_unique');
            $table->index(['payment_obligation_id', 'created_at'], 'allocation_intents_obligation_created_index');
        });

        Schema::create('confirmed_payment_reference_claims', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('store_id')->constrained()->restrictOnDelete();
            $table->foreignId('payment_reference_id')->constrained()->restrictOnDelete();
            $table->string('provider', 24);
            $table->string('reference_fingerprint', 64);
            $table->boolean('is_backfill')->default(false);
            $table->timestamp('claimed_at')->useCurrent();
            $table->timestamps();
            $table->unique(['store_id', 'provider', 'reference_fingerprint'], 'confirmed_reference_claim_unique');
            $table->unique('payment_reference_id');
        });

        Schema::table('payment_adjustments', function (Blueprint $table): void {
            $table->foreignId('payment_reference_id')->nullable()->after('parcel_id')->constrained()->restrictOnDelete();
            $table->unique('payment_reference_id');
            $table->decimal('expected_amount', 12, 2)->nullable()->after('status');
            $table->decimal('submitted_amount', 12, 2)->nullable()->after('expected_amount');
            $table->decimal('variance_amount', 12, 2)->nullable()->after('submitted_amount');
            $table->decimal('original_cod_amount', 12, 2)->nullable()->change();
            $table->decimal('revised_cod_amount', 12, 2)->nullable()->change();
        });

        Schema::table('payment_disputes', function (Blueprint $table): void {
            $table->string('affected_transition', 24)->default('release')->after('status');
            $table->string('resolution_disposition', 32)->nullable()->after('resolution_notes');
        });

        Schema::create('payment_adjustment_evidence', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_adjustment_id')->constrained()->restrictOnDelete();
            $table->foreignId('submitted_by_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('private_file_id')->constrained('private_files')->restrictOnDelete();
            $table->timestamp('submitted_at')->useCurrent();
            $table->timestamps();
            $table->index(['payment_adjustment_id', 'submitted_at'], 'adjustment_evidence_adjustment_submitted_index');
        });

        Schema::create('payment_dispute_evidence', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_dispute_id')->constrained()->restrictOnDelete();
            $table->foreignId('submitted_by_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('private_file_id')->constrained('private_files')->restrictOnDelete();
            $table->timestamp('submitted_at')->useCurrent();
            $table->timestamps();
            $table->index(['payment_dispute_id', 'submitted_at']);
        });

        $this->backfillConfirmedReferenceClaims();
    }

    public function down(): void
    {
        $this->assertRollbackSafe();

        Schema::dropIfExists('payment_dispute_evidence');
        Schema::dropIfExists('payment_adjustment_evidence');

        Schema::table('payment_disputes', function (Blueprint $table): void {
            $table->dropColumn('resolution_disposition');
        });
        Schema::table('payment_disputes', function (Blueprint $table): void {
            $table->dropColumn('affected_transition');
        });

        Schema::table('payment_adjustments', function (Blueprint $table): void {
            $table->dropUnique(['payment_reference_id']);
            $table->dropForeign(['payment_reference_id']);
            $table->dropColumn('payment_reference_id');
        });
        Schema::table('payment_adjustments', function (Blueprint $table): void {
            $table->dropColumn(['expected_amount', 'submitted_amount', 'variance_amount']);
        });
        Schema::table('payment_adjustments', function (Blueprint $table): void {
            $table->decimal('original_cod_amount', 12, 2)->nullable(false)->change();
            $table->decimal('revised_cod_amount', 12, 2)->nullable(false)->change();
        });

        Schema::dropIfExists('confirmed_payment_reference_claims');
        Schema::dropIfExists('payment_allocation_intents');

        Schema::table('payment_references', function (Blueprint $table): void {
            $table->dropColumn('variance_amount');
        });
        Schema::table('payment_references', function (Blueprint $table): void {
            $table->dropColumn('expected_amount');
        });
    }

    private function backfillConfirmedReferenceClaims(): void
    {
        $seen = [];
        DB::table('payment_references')
            ->join('bookings', 'bookings.id', '=', 'payment_references.booking_id')
            ->where('payment_references.status', 'confirmed')
            ->whereIn('payment_references.payment_method', ['gcash', 'maya'])
            ->whereNotNull('payment_references.external_reference')
            ->select('payment_references.id', 'payment_references.payment_method', 'payment_references.external_reference', 'bookings.store_id')
            ->orderBy('payment_references.id')
            ->each(function (object $reference) use (&$seen): void {
                $canonical = mb_strtolower(preg_replace('/\s+/u', ' ', trim($reference->external_reference)) ?? '');
                if ($canonical === '') {
                    return;
                }

                $fingerprint = hash_hmac('sha256', $canonical, (string) config('app.key'));
                $key = $reference->store_id.'|'.$reference->payment_method.'|'.$fingerprint;
                if (isset($seen[$key])) {
                    return;
                }

                $seen[$key] = true;
                DB::table('confirmed_payment_reference_claims')->insert([
                    'store_id' => $reference->store_id,
                    'payment_reference_id' => $reference->id,
                    'provider' => $reference->payment_method,
                    'reference_fingerprint' => $fingerprint,
                    'is_backfill' => true,
                    'claimed_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            });
    }

    private function assertRollbackSafe(): void
    {
        foreach (['payment_allocation_intents', 'payment_adjustment_evidence', 'payment_dispute_evidence'] as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("Cannot roll back Phase 5 while genuine records exist in {$table}.");
            }
        }

        if (DB::table('confirmed_payment_reference_claims')->where('is_backfill', false)->exists()
            || DB::table('payment_adjustments')->exists()
            || DB::table('payment_disputes')->exists()
            || DB::table('payment_references')->whereColumn('expected_amount', '<>', 'amount')->exists()
            || DB::table('payment_allocations')->where('source_key', 'like', 'v2:refund-settlement:%')->exists()) {
            throw new RuntimeException('Cannot roll back Phase 5 after Phase 5 payment activity has been recorded.');
        }
    }
};
