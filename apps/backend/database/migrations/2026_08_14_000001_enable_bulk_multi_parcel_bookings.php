<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::disableForeignKeyConstraints();
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('additional_small_parcel_fee', 12, 2)->nullable()->after('service_fee');
            $table->decimal('additional_medium_parcel_fee', 12, 2)->nullable()->after('additional_small_parcel_fee');
        });

        Schema::table('parcels', function (Blueprint $table): void {
            $table->unsignedTinyInteger('position')->nullable()->after('booking_id');
            $table->timestamp('scheduled_for')->nullable()->after('status');
            $table->timestamp('reservation_expires_at')->nullable()->after('scheduled_for')->index();
            $table->timestamp('expired_at')->nullable()->after('claimed_at');
            $table->decimal('allocated_fee', 12, 2)->nullable()->after('cod_amount');
            $table->boolean('is_base_fee')->default(false)->after('allocated_fee');
        });

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable()->after('booking_id')->constrained()->restrictOnDelete();
        });
        Schema::table('claim_credentials', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable()->after('booking_id')->constrained()->restrictOnDelete();
        });
        Schema::table('claim_verifications', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable()->after('booking_id')->constrained()->restrictOnDelete();
        });
        Schema::table('store_credit_ledger_entries', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable()->after('booking_id')->constrained()->restrictOnDelete();
            $table->index(['parcel_id', 'entry_type']);
        });

        DB::table('store_settings')->orderBy('id')->each(function (object $settings): void {
            $baseCents = $this->cents((string) $settings->service_fee);
            DB::table('store_settings')->where('id', $settings->id)->update([
                'additional_small_parcel_fee' => $this->money($this->roundHalfUp($baseCents, 50)),
                'additional_medium_parcel_fee' => $this->money($this->roundHalfUp($baseCents, 75)),
            ]);
        });

        DB::table('parcels')->orderBy('id')->each(function (object $parcel): void {
            $booking = DB::table('bookings')->where('id', $parcel->booking_id)->first();
            DB::table('parcels')->where('id', $parcel->id)->update([
                'position' => 1,
                'scheduled_for' => $booking?->scheduled_for,
                'reservation_expires_at' => $booking?->reservation_expires_at,
                'expired_at' => $booking?->status === 'expired' ? $booking->expired_at : null,
                'status' => $booking?->status === 'expired' && $parcel->status === 'pending' ? 'expired' : $parcel->status,
                'allocated_fee' => $booking?->service_fee ?? '0.00',
                'is_base_fee' => true,
            ]);

            DB::table('deferred_cod_records')->where('booking_id', $parcel->booking_id)->update(['parcel_id' => $parcel->id]);
            DB::table('claim_credentials')->where('booking_id', $parcel->booking_id)->update(['parcel_id' => $parcel->id]);
            DB::table('claim_verifications')->where('booking_id', $parcel->booking_id)->update(['parcel_id' => $parcel->id]);
            DB::table('store_credit_ledger_entries')->where('booking_id', $parcel->booking_id)->where('entry_type', 'parcel_debit')->update([
                'parcel_id' => $parcel->id,
                'source_key' => "parcel-receipt:{$parcel->id}",
            ]);
        });

        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('additional_small_parcel_fee', 12, 2)->default(7.50)->nullable(false)->change();
            $table->decimal('additional_medium_parcel_fee', 12, 2)->default(11.25)->nullable(false)->change();
        });
        // MySQL refuses to drop the index a foreign key uses (error 1553), so every index swap below
        // adds the replacement first or drops the booking_id foreign key first. SQLite and TiDB don't
        // enforce this, which is why it first showed up on the production MySQL server.
        Schema::table('parcels', function (Blueprint $table): void {
            $table->unsignedTinyInteger('position')->nullable(false)->change();
            $table->decimal('allocated_fee', 12, 2)->nullable(false)->change();
            $table->unique(['booking_id', 'position']);
            $table->dropUnique(['booking_id']);
            $table->index('booking_id');
        });

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable(false)->change();
            $table->dropForeign(['booking_id']);
            $table->dropUnique(['booking_id']);
            $table->unique('parcel_id');
        });
        Schema::table('claim_credentials', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable(false)->change();
            $table->dropForeign(['booking_id']);
            $table->dropUnique(['booking_id', 'generation']);
            $table->dropIndex(['booking_id', 'status', 'expires_at']);
            $table->unique(['parcel_id', 'generation']);
            $table->index(['parcel_id', 'status', 'expires_at']);
        });
        Schema::table('claim_verifications', function (Blueprint $table): void {
            $table->foreignId('parcel_id')->nullable(false)->change();
            $table->dropForeign(['booking_id']);
            $table->dropIndex(['booking_id', 'verified_at']);
            $table->index(['parcel_id', 'verified_at']);
        });

        Schema::table('deferred_cod_records', fn (Blueprint $table) => $table->dropColumn('booking_id'));
        Schema::table('claim_credentials', fn (Blueprint $table) => $table->dropColumn('booking_id'));
        Schema::table('claim_verifications', fn (Blueprint $table) => $table->dropColumn('booking_id'));
        Schema::table('bookings', function (Blueprint $table): void {
            $table->dropIndex(['reservation_expires_at']);
            $table->dropColumn(['scheduled_for', 'reservation_expires_at']);
        });
        Schema::enableForeignKeyConstraints();
    }

    public function down(): void
    {
        $hasMultiParcelBooking = DB::table('parcels')
            ->select('booking_id')
            ->groupBy('booking_id')
            ->havingRaw('COUNT(*) > 1')
            ->exists();
        if ($hasMultiParcelBooking) {
            throw new RuntimeException('Cannot roll back bulk multi-parcel bookings while bookings with multiple parcels exist. Archive that data in a separate migration first.');
        }

        Schema::disableForeignKeyConstraints();
        Schema::table('bookings', function (Blueprint $table): void {
            $table->timestamp('scheduled_for')->nullable()->after('payment_status');
            $table->timestamp('reservation_expires_at')->nullable()->after('response_deadline_at')->index();
        });
        Schema::table('deferred_cod_records', fn (Blueprint $table) => $table->foreignId('booking_id')->nullable()->after('id')->constrained()->restrictOnDelete());
        Schema::table('claim_credentials', fn (Blueprint $table) => $table->foreignId('booking_id')->nullable()->after('id')->constrained()->restrictOnDelete());
        Schema::table('claim_verifications', fn (Blueprint $table) => $table->foreignId('booking_id')->nullable()->after('claim_credential_id')->constrained()->restrictOnDelete());

        DB::table('parcels')->orderBy('id')->each(function (object $parcel): void {
            DB::table('bookings')->where('id', $parcel->booking_id)->update([
                'scheduled_for' => $parcel->scheduled_for,
                'reservation_expires_at' => $parcel->reservation_expires_at,
            ]);
            DB::table('deferred_cod_records')->where('parcel_id', $parcel->id)->update(['booking_id' => $parcel->booking_id]);
            DB::table('claim_credentials')->where('parcel_id', $parcel->id)->update(['booking_id' => $parcel->booking_id]);
            DB::table('claim_verifications')->where('parcel_id', $parcel->id)->update(['booking_id' => $parcel->booking_id]);
            DB::table('store_credit_ledger_entries')->where('parcel_id', $parcel->id)->update(['source_key' => "parcel-receipt:{$parcel->booking_id}"]);
        });

        // Same MySQL rule as in up(): drop a foreign key before its index, add a replacement index first.
        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->foreignId('booking_id')->nullable(false)->change();
            $table->dropForeign(['parcel_id']);
            $table->dropUnique(['parcel_id']);
            $table->unique('booking_id');
            $table->dropColumn('parcel_id');
        });
        Schema::table('claim_credentials', function (Blueprint $table): void {
            $table->foreignId('booking_id')->nullable(false)->change();
            $table->dropForeign(['parcel_id']);
            $table->dropUnique(['parcel_id', 'generation']);
            $table->dropIndex(['parcel_id', 'status', 'expires_at']);
            $table->unique(['booking_id', 'generation']);
            $table->index(['booking_id', 'status', 'expires_at']);
            $table->dropColumn('parcel_id');
        });
        Schema::table('claim_verifications', function (Blueprint $table): void {
            $table->foreignId('booking_id')->nullable(false)->change();
            $table->dropForeign(['parcel_id']);
            $table->dropIndex(['parcel_id', 'verified_at']);
            $table->index(['booking_id', 'verified_at']);
            $table->dropColumn('parcel_id');
        });
        Schema::table('store_credit_ledger_entries', function (Blueprint $table): void {
            $table->dropForeign(['parcel_id']);
            $table->dropIndex(['parcel_id', 'entry_type']);
            $table->dropColumn('parcel_id');
        });
        Schema::table('parcels', function (Blueprint $table): void {
            $table->unique('booking_id');
            $table->dropUnique(['booking_id', 'position']);
            $table->dropIndex(['booking_id']);
            $table->dropIndex(['reservation_expires_at']);
            $table->dropColumn(['position', 'scheduled_for', 'reservation_expires_at', 'expired_at', 'allocated_fee', 'is_base_fee']);
        });
        Schema::table('store_settings', fn (Blueprint $table) => $table->dropColumn(['additional_small_parcel_fee', 'additional_medium_parcel_fee']));
        Schema::enableForeignKeyConstraints();
    }

    private function cents(string $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad(substr($fraction, 0, 2), 2, '0');
    }

    private function roundHalfUp(int $cents, int $percent): int
    {
        return intdiv(($cents * $percent) + 50, 100);
    }

    private function money(int $cents): string
    {
        return number_format($cents / 100, 2, '.', '');
    }
};
