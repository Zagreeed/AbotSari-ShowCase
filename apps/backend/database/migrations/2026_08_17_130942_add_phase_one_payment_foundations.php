<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const BACKFILL_PREFIX = 'phase1-backfill:';

    public function up(): void
    {
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->boolean('digital_cod_prefunding_enabled')->default(false)->after('max_deferred_cod_amount');
            $table->boolean('cod_conversion_enabled')->default(false)->after('digital_cod_prefunding_enabled');
            $table->decimal('cod_conversion_rate', 5, 2)->default(0)->after('cod_conversion_enabled');
            $table->decimal('max_digital_cod_amount', 12, 2)->default(0)->after('cod_conversion_rate');
            $table->boolean('mixed_cod_funding_enabled')->default(false)->after('max_digital_cod_amount');
        });

        Schema::table('bookings', function (Blueprint $table): void {
            $table->unsignedSmallInteger('payment_workflow_version')->default(1)->after('payment_status')->index();
            $table->timestamp('payment_due_at')->nullable()->after('response_deadline_at')->index();
            $table->timestamp('payment_correction_due_at')->nullable()->after('payment_due_at')->index();
            $table->timestamp('payment_review_paused_at')->nullable()->after('payment_correction_due_at');
            $table->foreignId('payment_review_reference_id')->nullable()->after('payment_review_paused_at')->constrained('payment_references')->nullOnDelete();
            $table->string('store_terms_version_snapshot', 100)->nullable()->after('terms_accepted_at');
            $table->text('store_terms_snapshot')->nullable()->after('store_terms_version_snapshot');
        });

        Schema::table('parcels', function (Blueprint $table): void {
            $table->string('cod_funding_mode', 32)->default('legacy_unspecified')->after('cod_amount')->index();
            $table->string('digital_payment_provider', 24)->nullable()->after('cod_funding_mode');
            $table->decimal('digital_cod_amount', 12, 2)->nullable()->after('digital_payment_provider');
            $table->decimal('cash_cod_amount', 12, 2)->nullable()->after('digital_cod_amount');
            $table->decimal('cod_conversion_rate', 5, 2)->nullable()->after('cash_cod_amount');
            $table->decimal('cod_conversion_fee', 12, 2)->nullable()->after('cod_conversion_rate');
            $table->decimal('digital_expected_total', 12, 2)->nullable()->after('cod_conversion_fee');
            $table->decimal('cash_expected_total', 12, 2)->nullable()->after('digital_expected_total');
        });

        Schema::create('booking_credentials', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->string('token_hash', 64)->unique();
            $table->text('encrypted_payload')->nullable();
            $table->unsignedInteger('generation');
            $table->string('status', 32)->default('active');
            $table->timestamp('generated_at')->useCurrent();
            $table->timestamp('expires_at')->index();
            $table->timestamp('used_at')->nullable();
            $table->timestamp('invalidated_at')->nullable();
            $table->string('invalidation_reason')->nullable();
            $table->timestamps();
            $table->unique(['booking_id', 'generation']);
            $table->index(['booking_id', 'status', 'expires_at']);
        });

        Schema::create('payment_receiver_snapshots', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->string('provider', 24);
            $table->text('account_identifier');
            $table->string('masked_identifier', 150);
            $table->text('payment_instructions')->nullable();
            $table->foreignId('private_qr_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->timestamps();
            $table->unique(['booking_id', 'provider']);
        });

        Schema::create('payment_adjustments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->foreignId('parcel_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('created_by_user_id')->constrained('users')->restrictOnDelete();
            $table->string('adjustment_type', 40);
            $table->string('status', 32)->default('proposed');
            $table->decimal('original_cod_amount', 12, 2);
            $table->decimal('revised_cod_amount', 12, 2);
            $table->decimal('revised_digital_cod_amount', 12, 2)->nullable();
            $table->decimal('revised_cash_cod_amount', 12, 2)->nullable();
            $table->decimal('revised_conversion_rate', 5, 2)->nullable();
            $table->decimal('revised_conversion_fee', 12, 2)->nullable();
            $table->text('reason');
            $table->timestamp('proposed_at')->useCurrent();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
            $table->index(['booking_id', 'status', 'created_at']);
            $table->index(['parcel_id', 'status']);
        });

        Schema::create('payment_obligations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->foreignId('parcel_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('payment_adjustment_id')->nullable()->constrained('payment_adjustments')->restrictOnDelete();
            $table->string('obligation_type', 48);
            $table->string('direction', 16);
            $table->string('due_stage', 32);
            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('source_key', 191)->nullable()->unique();
            $table->timestamps();
            $table->index(['booking_id', 'direction', 'due_stage']);
            $table->index(['parcel_id', 'obligation_type']);
        });

        Schema::create('payment_allocations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_reference_id')->constrained()->restrictOnDelete();
            $table->foreignId('payment_obligation_id')->constrained()->restrictOnDelete();
            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('PHP');
            $table->string('source_key', 191)->nullable()->unique();
            $table->timestamp('allocated_at')->useCurrent();
            $table->timestamps();
            $table->unique(['payment_reference_id', 'payment_obligation_id'], 'payment_allocations_reference_obligation_unique');
            $table->index(['payment_obligation_id', 'allocated_at']);
        });

        Schema::create('payment_disputes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('booking_id')->constrained()->restrictOnDelete();
            $table->foreignId('parcel_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('payment_obligation_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('payment_adjustment_id')->nullable()->constrained('payment_adjustments')->restrictOnDelete();
            $table->foreignId('opened_by_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('resolved_by_administrator_profile_id')->nullable()->constrained('administrator_profiles')->nullOnDelete();
            $table->string('status', 32)->default('open');
            $table->text('summary');
            $table->foreignId('evidence_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->text('resolution_notes')->nullable();
            $table->timestamp('opened_at')->useCurrent();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
            $table->index(['booking_id', 'status', 'created_at']);
            $table->index(['payment_obligation_id', 'status']);
        });

        DB::transaction(function (): void {
            DB::table('bookings')->update(['payment_workflow_version' => 1]);

            DB::table('parcels')->orderBy('id')->each(function (object $parcel): void {
                DB::table('parcels')->where('id', $parcel->id)->update($parcel->is_cod ? [
                    'cod_funding_mode' => 'legacy_unspecified',
                    'digital_payment_provider' => null,
                    'digital_cod_amount' => null,
                    'cash_cod_amount' => null,
                    'cod_conversion_rate' => null,
                    'cod_conversion_fee' => null,
                    'digital_expected_total' => null,
                    'cash_expected_total' => null,
                ] : [
                    'cod_funding_mode' => 'none',
                    'digital_payment_provider' => null,
                    'digital_cod_amount' => '0.00',
                    'cash_cod_amount' => '0.00',
                    'cod_conversion_rate' => '0.00',
                    'cod_conversion_fee' => '0.00',
                    'digital_expected_total' => '0.00',
                    'cash_expected_total' => '0.00',
                ]);
            });

            $now = now();
            DB::table('bookings')->orderBy('id')->each(function (object $booking) use ($now): void {
                DB::table('payment_obligations')->insert([
                    'booking_id' => $booking->id,
                    'parcel_id' => null,
                    'payment_adjustment_id' => null,
                    'obligation_type' => 'service_fee',
                    'direction' => 'inbound',
                    'due_stage' => 'claim',
                    'amount' => $booking->service_fee,
                    'currency' => $booking->currency,
                    'source_key' => self::BACKFILL_PREFIX."service-fee:{$booking->id}",
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            });

            DB::table('deferred_cod_records')
                ->join('parcels', 'parcels.id', '=', 'deferred_cod_records.parcel_id')
                ->select('deferred_cod_records.id', 'deferred_cod_records.parcel_id', 'deferred_cod_records.cod_amount', 'parcels.booking_id')
                ->orderBy('deferred_cod_records.id')
                ->each(function (object $record) use ($now): void {
                    DB::table('payment_obligations')->insert([
                        'booking_id' => $record->booking_id,
                        'parcel_id' => $record->parcel_id,
                        'payment_adjustment_id' => null,
                        'obligation_type' => 'deferred_cod_reimbursement',
                        'direction' => 'inbound',
                        'due_stage' => 'claim',
                        'amount' => $record->cod_amount,
                        'currency' => 'PHP',
                        'source_key' => self::BACKFILL_PREFIX."deferred-cod:{$record->id}",
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                });

            DB::table('payment_references')->where('status', 'confirmed')->orderBy('id')->each(function (object $reference) use ($now): void {
                $sourceKey = match ($reference->purpose) {
                    'service_fee' => $reference->booking_id ? self::BACKFILL_PREFIX."service-fee:{$reference->booking_id}" : null,
                    'deferred_cod_reimbursement' => $reference->deferred_cod_record_id ? self::BACKFILL_PREFIX."deferred-cod:{$reference->deferred_cod_record_id}" : null,
                    default => null,
                };
                if ($sourceKey === null) {
                    return;
                }

                $obligationId = DB::table('payment_obligations')->where('source_key', $sourceKey)->value('id');
                if ($obligationId === null) {
                    return;
                }

                DB::table('payment_allocations')->insert([
                    'payment_reference_id' => $reference->id,
                    'payment_obligation_id' => $obligationId,
                    'amount' => $reference->amount,
                    'currency' => $reference->currency,
                    'source_key' => self::BACKFILL_PREFIX."allocation:{$reference->id}:{$obligationId}",
                    'allocated_at' => $reference->verified_at ?? $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            });
        });
    }

    public function down(): void
    {
        $this->assertRollbackSafe();

        DB::table('payment_allocations')->where('source_key', 'like', self::BACKFILL_PREFIX.'%')->delete();
        DB::table('payment_obligations')->where('source_key', 'like', self::BACKFILL_PREFIX.'%')->delete();

        Schema::dropIfExists('payment_disputes');
        Schema::dropIfExists('payment_allocations');
        Schema::dropIfExists('payment_obligations');
        Schema::dropIfExists('payment_adjustments');
        Schema::dropIfExists('payment_receiver_snapshots');
        Schema::dropIfExists('booking_credentials');

        Schema::table('parcels', function (Blueprint $table): void {
            $table->dropIndex(['cod_funding_mode']);
            $table->dropColumn(['cod_funding_mode', 'digital_payment_provider', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total']);
        });

        Schema::table('bookings', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('payment_review_reference_id');
            $table->dropIndex(['payment_workflow_version']);
            $table->dropIndex(['payment_due_at']);
            $table->dropIndex(['payment_correction_due_at']);
            $table->dropColumn(['payment_workflow_version', 'payment_due_at', 'payment_correction_due_at', 'payment_review_paused_at', 'store_terms_version_snapshot', 'store_terms_snapshot']);
        });

        Schema::table('store_settings', function (Blueprint $table): void {
            $table->dropColumn(['digital_cod_prefunding_enabled', 'cod_conversion_enabled', 'cod_conversion_rate', 'max_digital_cod_amount', 'mixed_cod_funding_enabled']);
        });
    }

    private function assertRollbackSafe(): void
    {
        foreach (['booking_credentials', 'payment_receiver_snapshots', 'payment_adjustments', 'payment_disputes'] as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("Cannot roll back Phase 1 while genuine records exist in {$table}.");
            }
        }

        foreach (['payment_obligations', 'payment_allocations'] as $table) {
            $hasGenuineRecords = DB::table($table)
                ->where(fn ($query) => $query->whereNull('source_key')->orWhere('source_key', 'not like', self::BACKFILL_PREFIX.'%'))
                ->exists();
            if ($hasGenuineRecords) {
                throw new RuntimeException("Cannot roll back Phase 1 while genuine records exist in {$table}.");
            }
        }

        $settingsChanged = DB::table('store_settings')->where(function ($query): void {
            $query->where('digital_cod_prefunding_enabled', true)
                ->orWhere('cod_conversion_enabled', true)
                ->orWhere('cod_conversion_rate', '<>', 0)
                ->orWhere('max_digital_cod_amount', '<>', 0)
                ->orWhere('mixed_cod_funding_enabled', true);
        })->exists();
        if ($settingsChanged) {
            throw new RuntimeException('Cannot roll back Phase 1 after COD funding settings have been configured.');
        }

        $bookingChanged = DB::table('bookings')->where(function ($query): void {
            $query->where('payment_workflow_version', '<>', 1)
                ->orWhereNotNull('payment_due_at')
                ->orWhereNotNull('payment_correction_due_at')
                ->orWhereNotNull('payment_review_paused_at')
                ->orWhereNotNull('payment_review_reference_id')
                ->orWhereNotNull('store_terms_version_snapshot')
                ->orWhereNotNull('store_terms_snapshot');
        })->exists();
        if ($bookingChanged) {
            throw new RuntimeException('Cannot roll back Phase 1 after a booking has recorded Phase 1 workflow evidence.');
        }

        DB::table('parcels')->orderBy('id')->each(function (object $parcel): void {
            $moneyFields = ['digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total'];
            if ($parcel->is_cod) {
                $safe = $parcel->cod_funding_mode === 'legacy_unspecified' && $parcel->digital_payment_provider === null;
                foreach ($moneyFields as $field) {
                    $safe = $safe && $parcel->{$field} === null;
                }
            } else {
                $safe = $parcel->cod_funding_mode === 'none' && $parcel->digital_payment_provider === null;
                foreach ($moneyFields as $field) {
                    $safe = $safe && (float) $parcel->{$field} === 0.0;
                }
            }

            if (! $safe) {
                throw new RuntimeException("Cannot roll back Phase 1 after parcel {$parcel->id} has recorded a funding snapshot.");
            }
        });
    }
};
