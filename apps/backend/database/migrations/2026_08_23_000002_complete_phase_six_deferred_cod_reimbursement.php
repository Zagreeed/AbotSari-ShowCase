<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->char('currency', 3)->nullable()->after('max_coverage');
            $table->boolean('conversion_enabled_snapshot')->nullable()->after('currency');
            $table->decimal('conversion_rate_snapshot', 5, 2)->nullable()->after('conversion_enabled_snapshot');
            $table->decimal('digital_conversion_fee', 12, 2)->nullable()->after('conversion_rate_snapshot');
            $table->decimal('digital_reimbursement_total', 12, 2)->nullable()->after('digital_conversion_fee');
            $table->string('reimbursement_method', 24)->nullable()->after('digital_reimbursement_total');
            $table->index(['reimbursement_method', 'status']);
        });

        $this->backfillTrustedAcceptanceTerms();
    }

    public function down(): void
    {
        $hasMethodEvidence = DB::table('deferred_cod_records')->whereNotNull('reimbursement_method')->exists();
        $hasFeeEvidence = DB::table('payment_obligations')->where('source_key', 'like', 'phase6:deferred-conversion:%')->exists();
        $hasAllocationEvidence = DB::table('payment_allocations')
            ->join('payment_references', 'payment_references.id', '=', 'payment_allocations.payment_reference_id')
            ->whereNotNull('payment_references.deferred_cod_record_id')
            ->where('payment_allocations.source_key', 'like', 'phase6:%')
            ->exists();

        if ($hasMethodEvidence || $hasFeeEvidence || $hasAllocationEvidence) {
            throw new RuntimeException('Cannot roll back Phase 6 after Deferred-COD reimbursement evidence has been recorded.');
        }

        Schema::table('deferred_cod_records', function (Blueprint $table): void {
            $table->dropIndex(['reimbursement_method', 'status']);
            $table->dropColumn([
                'currency',
                'conversion_enabled_snapshot',
                'conversion_rate_snapshot',
                'digital_conversion_fee',
                'digital_reimbursement_total',
                'reimbursement_method',
            ]);
        });
    }

    private function backfillTrustedAcceptanceTerms(): void
    {
        DB::table('deferred_cod_records')
            ->join('parcels', 'parcels.id', '=', 'deferred_cod_records.parcel_id')
            ->join('bookings', 'bookings.id', '=', 'parcels.booking_id')
            ->where('bookings.payment_workflow_version', 2)
            ->whereNotNull('bookings.accepted_at')
            ->whereNotNull('bookings.store_terms_snapshot')
            ->select([
                'deferred_cod_records.id',
                'deferred_cod_records.cod_amount',
                'bookings.currency',
                'bookings.store_terms_snapshot',
            ])
            ->orderBy('deferred_cod_records.id')
            ->each(function (object $row): void {
                $terms = $this->decryptTerms((string) $row->store_terms_snapshot);
                if (! is_array($terms)
                    || ! array_key_exists('cod_conversion_enabled', $terms)
                    || ! array_key_exists('cod_conversion_rate', $terms)) {
                    return;
                }

                $enabled = filter_var($terms['cod_conversion_enabled'], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
                $rateHundredths = $this->rateHundredths($terms['cod_conversion_rate']);
                $principalCents = $this->moneyCents((string) $row->cod_amount);
                if ($enabled === null || $rateHundredths === null || $principalCents === null) {
                    return;
                }

                $effectiveRate = $enabled ? $rateHundredths : 0;
                $feeCents = $this->roundHalfUp($principalCents, $effectiveRate);
                DB::table('deferred_cod_records')->where('id', $row->id)->update([
                    'currency' => in_array($row->currency, ['PHP'], true) ? $row->currency : 'PHP',
                    'conversion_enabled_snapshot' => $enabled,
                    'conversion_rate_snapshot' => $this->money($effectiveRate),
                    'digital_conversion_fee' => $this->money($feeCents),
                    'digital_reimbursement_total' => $this->money($principalCents + $feeCents),
                ]);
            });
    }

    private function decryptTerms(string $encrypted): ?array
    {
        try {
            $decoded = json_decode(Crypt::decryptString($encrypted), true, flags: JSON_THROW_ON_ERROR);

            return is_array($decoded) ? $decoded : null;
        } catch (Throwable) {
            return null;
        }
    }

    private function rateHundredths(mixed $rate): ?int
    {
        $cents = $this->moneyCents((string) $rate);

        return $cents !== null && $cents <= 500 ? $cents : null;
    }

    private function moneyCents(string $amount): ?int
    {
        if (preg_match('/^\d+(?:\.\d{1,2})?$/D', $amount) !== 1) {
            return null;
        }

        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad($fraction, 2, '0');
    }

    private function roundHalfUp(int $principalCents, int $rateHundredths): int
    {
        $wholeUnits = intdiv($principalCents, 10_000) * $rateHundredths;
        $remainder = intdiv((($principalCents % 10_000) * $rateHundredths) + 5_000, 10_000);

        return $wholeUnits + $remainder;
    }

    private function money(int $cents): string
    {
        return intdiv($cents, 100).'.'.str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);
    }
};
