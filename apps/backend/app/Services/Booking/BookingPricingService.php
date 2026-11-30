<?php

namespace App\Services\Booking;

use App\Enums\ParcelSize;
use App\Enums\PaymentMethod;
use App\Models\StoreSetting;
use App\Support\Money;

final class BookingPricingService
{
    private readonly CodPricingService $codPricing;

    public function __construct(?CodPricingService $codPricing = null)
    {
        $this->codPricing = $codPricing ?? new CodPricingService;
    }

    /**
     * Every parcel pays its store's full fee for its size (PR-01); the booking fee is their sum
     * (PR-02). There is no base fee, add-on, covered parcel or bulk discount.
     *
     * @param  array<int, ParcelSize>  $sizes
     * @return array{combined_service_fee: string, line_items: list<array{parcel_index: int, size_category: string, allocated_fee: string}>}
     */
    public function calculate(StoreSetting $settings, array $sizes): array
    {
        $fees = [
            ParcelSize::Small->value => Money::toCents((string) $settings->small_parcel_fee),
            ParcelSize::Medium->value => Money::toCents((string) $settings->medium_parcel_fee),
        ];

        $total = 0;
        $lineItems = [];
        foreach ($sizes as $index => $size) {
            $total += $fees[$size->value];
            $lineItems[] = [
                'parcel_index' => (int) $index,
                'size_category' => $size->value,
                'allocated_fee' => Money::formatCents($fees[$size->value]),
            ];
        }

        return ['combined_service_fee' => Money::formatCents($total), 'line_items' => $lineItems];
    }

    /**
     * @param  array<int, array{size_category: ParcelSize, is_cod: bool, cod_amount: string, cod_funding_mode: mixed, digital_payment_provider: mixed, digital_cod_amount: string, cash_cod_amount: string}>  $parcels
     * @return array{service_fee: array, cod: array, totals: array{service_fee: string, cod_amount: string, cod_conversion_fee: string, digital_due: string, cash_due: string, grand_total: string}}
     */
    public function calculatePaymentBreakdown(StoreSetting $settings, PaymentMethod $serviceFeeMethod, array $parcels): array
    {
        $serviceFee = $this->calculate($settings, array_map(
            fn (array $parcel): ParcelSize => $parcel['size_category'],
            $parcels,
        ));
        $cod = $this->codPricing->calculate($settings, $parcels);
        $serviceFeeCents = Money::toCents($serviceFee['combined_service_fee']);
        $digitalDueCents = Money::toCents($cod['totals']['digital_expected_total']);
        $cashDueCents = Money::toCents($cod['totals']['cash_expected_total']);

        if ($serviceFeeMethod === PaymentMethod::Cash) {
            $cashDueCents += $serviceFeeCents;
        } else {
            $digitalDueCents += $serviceFeeCents;
        }

        return [
            'service_fee' => $serviceFee,
            'cod' => $cod,
            'totals' => [
                'service_fee' => Money::formatCents($serviceFeeCents),
                'cod_amount' => $cod['totals']['cod_amount'],
                'cod_conversion_fee' => $cod['totals']['cod_conversion_fee'],
                'digital_due' => Money::formatCents($digitalDueCents),
                'cash_due' => Money::formatCents($cashDueCents),
                'grand_total' => Money::formatCents($digitalDueCents + $cashDueCents),
            ],
        ];
    }

    /**
     * `digital` is null when every COD parcel is Deferred: that booking settles in one cash payment
     * at the counter, so quoting a digital total would advertise a method it cannot use.
     *
     * @return list<array{parcel_index: int, principal_amount: string, cash: array{currency: string, principal_amount: string, conversion_enabled: bool, conversion_rate: string, conversion_fee: string, total_due: string}, digital: array{currency: string, principal_amount: string, conversion_enabled: bool, conversion_rate: string, conversion_fee: string, total_due: string}|null}>
     */
    public function deferredEstimates(StoreSetting $settings, array $parcels): array
    {
        $cod = array_filter($parcels, fn (array $parcel): bool => (bool) ($parcel['is_cod'] ?? false));
        $allDeferred = $cod !== [] && ! array_filter($cod, fn (array $parcel): bool => ! ($parcel['deferred_cod_requested'] ?? false));

        $estimates = [];
        foreach ($parcels as $index => $parcel) {
            if (! ($parcel['deferred_cod_requested'] ?? false)) {
                continue;
            }
            $principal = (string) $parcel['cod_amount'];
            $estimates[] = [
                'parcel_index' => (int) $index,
                'principal_amount' => $principal,
                'cash' => $this->codPricing->calculateDeferredReimbursement($settings, $principal, PaymentMethod::Cash),
                'digital' => $allDeferred ? null : $this->codPricing->calculateDeferredReimbursement($settings, $principal, PaymentMethod::Gcash),
            ];
        }

        return $estimates;
    }
}
