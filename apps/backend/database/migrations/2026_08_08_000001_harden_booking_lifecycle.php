<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->unsignedInteger('reserved_parcel_count')->default(0)->after('current_parcel_count');
        });

        Schema::table('bookings', function (Blueprint $table): void {
            $table->timestamp('reservation_expires_at')->nullable()->after('response_deadline_at')->index();
        });

        Schema::table('claim_credentials', function (Blueprint $table): void {
            $table->text('encrypted_payload')->nullable()->after('token_hash');
        });

        Schema::table('claim_verifications', function (Blueprint $table): void {
            $table->timestamp('expires_at')->nullable()->after('verified_at')->index();
        });

        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->string('deduplication_key', 180)->nullable()->after('event_type')->unique();
        });

        DB::table('store_settings')->orderBy('id')->each(function (object $settings): void {
            $held = DB::table('parcels')
                ->join('bookings', 'bookings.id', '=', 'parcels.booking_id')
                ->where('bookings.store_id', $settings->store_id)
                ->where('parcels.status', 'received')
                ->count();
            $reserved = DB::table('parcels')
                ->join('bookings', 'bookings.id', '=', 'parcels.booking_id')
                ->where('bookings.store_id', $settings->store_id)
                ->where('bookings.status', 'active')
                ->where('parcels.status', 'pending')
                ->count();

            DB::table('store_settings')->where('id', $settings->id)->update([
                'current_parcel_count' => $held,
                'reserved_parcel_count' => $reserved,
            ]);
        });
    }

    public function down(): void
    {
        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->dropUnique(['deduplication_key']);
            $table->dropColumn('deduplication_key');
        });
        Schema::table('claim_verifications', function (Blueprint $table): void {
            $table->dropIndex(['expires_at']);
            $table->dropColumn('expires_at');
        });
        Schema::table('claim_credentials', fn (Blueprint $table) => $table->dropColumn('encrypted_payload'));
        Schema::table('bookings', function (Blueprint $table): void {
            $table->dropIndex(['reservation_expires_at']);
            $table->dropColumn('reservation_expires_at');
        });
        Schema::table('store_settings', fn (Blueprint $table) => $table->dropColumn('reserved_parcel_count'));
    }
};
