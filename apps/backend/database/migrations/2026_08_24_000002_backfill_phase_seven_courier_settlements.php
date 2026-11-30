<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const LEGACY_REASON = 'Phase 7 migration grandfathered a COD parcel already in store custody or claimed.';

    public function up(): void
    {
        $now = now();

        DB::table('parcels')
            ->join('bookings', 'bookings.id', '=', 'parcels.booking_id')
            ->where('parcels.is_cod', true)
            ->whereIn('parcels.status', ['received', 'claimed'])
            ->whereNotExists(function ($query): void {
                $query->selectRaw('1')
                    ->from('courier_settlements')
                    ->whereColumn('courier_settlements.parcel_id', 'parcels.id');
            })
            ->select(['parcels.id', 'parcels.cod_amount', 'bookings.currency'])
            ->orderBy('parcels.id')
            ->each(function (object $parcel) use ($now): void {
                $settlementId = DB::table('courier_settlements')->insertGetId([
                    'parcel_id' => $parcel->id,
                    'status' => 'legacy_grandfathered',
                    'funding_source' => 'legacy_unspecified',
                    'expected_cod_amount' => $parcel->cod_amount,
                    'actual_cod_amount' => null,
                    'effective_cod_amount' => null,
                    'currency' => $parcel->currency,
                    'paid_at' => null,
                    'refused_at' => null,
                    'reversed_at' => null,
                    'recovered_at' => null,
                    'lock_version' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('courier_settlement_events')->insert([
                    'courier_settlement_id' => $settlementId,
                    'event_type' => 'legacy_grandfathered',
                    'actor_user_id' => null,
                    'reason' => self::LEGACY_REASON,
                    'private_file_id' => null,
                    'occurred_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            });
    }

    public function down(): void
    {
        $settlementIds = DB::table('courier_settlement_events')
            ->where('event_type', 'legacy_grandfathered')
            ->where('reason', self::LEGACY_REASON)
            ->pluck('courier_settlement_id');

        DB::table('courier_settlement_events')
            ->whereIn('courier_settlement_id', $settlementIds)
            ->where('event_type', 'legacy_grandfathered')
            ->where('reason', self::LEGACY_REASON)
            ->delete();
        DB::table('courier_settlements')
            ->whereIn('id', $settlementIds)
            ->where('status', 'legacy_grandfathered')
            ->delete();
    }
};
