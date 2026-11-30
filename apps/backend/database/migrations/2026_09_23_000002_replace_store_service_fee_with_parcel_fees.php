<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Replaces the PD-02 base fee + size add-ons with full per-parcel small/medium fees, moving every
 * existing store into the pricing policy in force (ABOTSARI_PRICING_MODEL.md section 9):
 *
 *   small  = clamp(service_fee, small_fee_min, small_fee_max)
 *   medium = clamp(max(service_fee, medium_fee_min), medium_fee_min, medium_fee_max)
 *
 * Enabled rates are clamped into the policy ranges too. Historical booking and parcel snapshots
 * are not touched. The backfill runs in PHP on integer centavos so SQLite, MySQL and TiDB behave
 * the same. Owners are not notified; each store whose values change gets one audit_logs row.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::disableForeignKeyConstraints();
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('small_parcel_fee', 12, 2)->nullable()->after('store_id');
            $table->decimal('medium_parcel_fee', 12, 2)->nullable()->after('small_parcel_fee');
        });

        $policy = DB::table('pricing_policies')->orderByDesc('version')->first();
        $now = now();

        DB::table('store_settings')->orderBy('id')->each(function (object $settings) use ($policy, $now): void {
            $base = $this->cents($settings->service_fee);
            $small = $this->clamp($base, $this->cents($policy->small_fee_min), $this->cents($policy->small_fee_max));
            $medium = $this->clamp(max($base, $this->cents($policy->medium_fee_min)), $this->cents($policy->medium_fee_min), $this->cents($policy->medium_fee_max));
            if ($medium < $small) {
                throw new RuntimeException("Store settings {$settings->id} would price a medium parcel below a small one.");
            }

            $conversion = $this->cents($settings->cod_conversion_rate);
            if ($settings->digital_cod_prefunding_enabled && $settings->cod_conversion_enabled) {
                $conversion = $this->clamp($conversion, $this->cents($policy->conversion_rate_min), $this->cents($policy->conversion_rate_max));
            }
            $premium = $this->cents($settings->deferred_cod_premium_rate);
            if ($settings->deferred_cod_enabled) {
                $premium = $this->clamp($premium, $this->cents($policy->deferred_premium_rate_min), $this->cents($policy->deferred_premium_rate_max));
            }

            $after = [
                'small_parcel_fee' => $this->money($small),
                'medium_parcel_fee' => $this->money($medium),
                'cod_conversion_rate' => $this->money($conversion),
                'deferred_cod_premium_rate' => $this->money($premium),
            ];
            DB::table('store_settings')->where('id', $settings->id)->update($after);

            $changed = $small !== $base || $medium !== $base
                || $conversion !== $this->cents($settings->cod_conversion_rate)
                || $premium !== $this->cents($settings->deferred_cod_premium_rate);
            if ($changed) {
                DB::table('audit_logs')->insert([
                    'actor_user_id' => null,
                    'subject_type' => 'App\\Models\\Store',
                    'subject_id' => $settings->store_id,
                    'action' => 'store.settings.migrated_to_parcel_fees',
                    'outcome' => 'success',
                    'metadata' => json_encode([
                        'policy_version' => (int) $policy->version,
                        'before' => [
                            'service_fee' => $this->money($base),
                            'additional_small_parcel_fee' => $this->money($this->cents($settings->additional_small_parcel_fee)),
                            'additional_medium_parcel_fee' => $this->money($this->cents($settings->additional_medium_parcel_fee)),
                            'cod_conversion_rate' => $this->money($this->cents($settings->cod_conversion_rate)),
                            'deferred_cod_premium_rate' => $this->money($this->cents($settings->deferred_cod_premium_rate)),
                        ],
                        'after' => $after,
                    ]),
                    'occurred_at' => $now,
                ]);
            }
        });

        // No column default: a new store must receive the policy defaults, never a stale constant.
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('small_parcel_fee', 12, 2)->nullable(false)->change();
            $table->decimal('medium_parcel_fee', 12, 2)->nullable(false)->change();
        });
        // One column per statement keeps older TiDB (no multi-schema change) happy.
        foreach (['service_fee', 'additional_small_parcel_fee', 'additional_medium_parcel_fee'] as $column) {
            Schema::table('store_settings', fn (Blueprint $table) => $table->dropColumn($column));
        }
        Schema::enableForeignKeyConstraints();
    }

    /**
     * Lossy by nature: the PD-02 columns are re-derived from the small fee with the original
     * 2026_08_14 backfill (add-ons at 50% / 75% of the base, half-up), and clamped rates stay
     * clamped. Historical bookings never depended on these columns.
     */
    public function down(): void
    {
        Schema::disableForeignKeyConstraints();
        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('service_fee', 12, 2)->nullable()->after('store_id');
            $table->decimal('additional_small_parcel_fee', 12, 2)->nullable()->after('service_fee');
            $table->decimal('additional_medium_parcel_fee', 12, 2)->nullable()->after('additional_small_parcel_fee');
        });

        DB::table('store_settings')->orderBy('id')->each(function (object $settings): void {
            $base = $this->clamp($this->cents($settings->small_parcel_fee), 1_500, 5_000);
            DB::table('store_settings')->where('id', $settings->id)->update([
                'service_fee' => $this->money($base),
                'additional_small_parcel_fee' => $this->money(intdiv(($base * 50) + 50, 100)),
                'additional_medium_parcel_fee' => $this->money(intdiv(($base * 75) + 50, 100)),
            ]);
        });

        Schema::table('store_settings', function (Blueprint $table): void {
            $table->decimal('service_fee', 12, 2)->default(15)->nullable(false)->change();
            $table->decimal('additional_small_parcel_fee', 12, 2)->default(7.50)->nullable(false)->change();
            $table->decimal('additional_medium_parcel_fee', 12, 2)->default(11.25)->nullable(false)->change();
        });
        foreach (['small_parcel_fee', 'medium_parcel_fee'] as $column) {
            Schema::table('store_settings', fn (Blueprint $table) => $table->dropColumn($column));
        }
        Schema::enableForeignKeyConstraints();
    }

    private function cents(mixed $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', (string) $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad(substr($fraction, 0, 2), 2, '0');
    }

    private function money(int $cents): string
    {
        return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100);
    }

    private function clamp(int $value, int $minimum, int $maximum): int
    {
        return max($minimum, min($value, $maximum));
    }
};
