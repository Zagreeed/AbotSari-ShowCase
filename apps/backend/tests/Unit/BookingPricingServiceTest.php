<?php

use App\Enums\CodFundingMode;
use App\Enums\ParcelSize;
use App\Enums\PaymentMethod;
use App\Models\StoreSetting;
use App\Services\Booking\BookingPricingService;
use App\Services\Booking\CodPricingService;

function bookingPricingSettings(): StoreSetting
{
    return new StoreSetting([
        'small_parcel_fee' => '30.00',
        'medium_parcel_fee' => '35.00',
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '50000.00',
        'mixed_cod_funding_enabled' => true,
    ]);
}

function bookingPricingParcel(array $overrides = []): array
{
    return [
        'size_category' => ParcelSize::Small,
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_payment_provider' => null,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        ...$overrides,
    ];
}

it('reproduces approved payment examples A through D', function (PaymentMethod $serviceMethod, array $parcel, array $totals): void {
    $result = (new BookingPricingService(new CodPricingService))->calculatePaymentBreakdown(
        bookingPricingSettings(),
        $serviceMethod,
        [bookingPricingParcel($parcel)],
    );

    expect($result['totals'])->toBe($totals);
})->with([
    'A prepaid digital' => [PaymentMethod::Gcash, [], [
        'service_fee' => '30.00', 'cod_amount' => '0.00', 'cod_conversion_fee' => '0.00',
        'digital_due' => '30.00', 'cash_due' => '0.00', 'grand_total' => '30.00',
    ]],
    'B full cash COD' => [PaymentMethod::Cash, [
        'is_cod' => true, 'cod_amount' => '1000.00', 'cod_funding_mode' => CodFundingMode::Cash,
        'digital_payment_provider' => null, 'digital_cod_amount' => '0.00', 'cash_cod_amount' => '1000.00',
    ], [
        'service_fee' => '30.00', 'cod_amount' => '1000.00', 'cod_conversion_fee' => '0.00',
        'digital_due' => '0.00', 'cash_due' => '1030.00', 'grand_total' => '1030.00',
    ]],
    'C full digital COD' => [PaymentMethod::Gcash, [
        'is_cod' => true, 'cod_amount' => '1000.00', 'cod_funding_mode' => CodFundingMode::Digital,
        'digital_payment_provider' => PaymentMethod::Gcash, 'digital_cod_amount' => '1000.00',
    ], [
        'service_fee' => '30.00', 'cod_amount' => '1000.00', 'cod_conversion_fee' => '20.00',
        'digital_due' => '1050.00', 'cash_due' => '0.00', 'grand_total' => '1050.00',
    ]],
    'D mixed COD' => [PaymentMethod::Gcash, [
        'is_cod' => true, 'cod_amount' => '1000.00', 'cod_funding_mode' => CodFundingMode::Mixed,
        'digital_payment_provider' => PaymentMethod::Gcash, 'digital_cod_amount' => '600.00', 'cash_cod_amount' => '400.00',
    ], [
        'service_fee' => '30.00', 'cod_amount' => '1000.00', 'cod_conversion_fee' => '12.00',
        'digital_due' => '642.00', 'cash_due' => '400.00', 'grand_total' => '1042.00',
    ]],
]);

it('prices a two-medium combined transfer at the sum of both full parcel fees', function (): void {
    $settings = bookingPricingSettings();

    $result = (new BookingPricingService(new CodPricingService))->calculatePaymentBreakdown($settings, PaymentMethod::Gcash, [
        bookingPricingParcel([
            'size_category' => ParcelSize::Medium,
            'is_cod' => true, 'cod_amount' => '600.00', 'cod_funding_mode' => CodFundingMode::Digital,
            'digital_payment_provider' => PaymentMethod::Gcash, 'digital_cod_amount' => '600.00',
        ]),
        bookingPricingParcel([
            'size_category' => ParcelSize::Medium,
            'is_cod' => true, 'cod_amount' => '400.00', 'cod_funding_mode' => CodFundingMode::Digital,
            'digital_payment_provider' => PaymentMethod::Gcash, 'digital_cod_amount' => '400.00',
        ]),
    ]);

    expect($result['totals'])->toBe([
        'service_fee' => '70.00', 'cod_amount' => '1000.00', 'cod_conversion_fee' => '20.00',
        'digital_due' => '1090.00', 'cash_due' => '0.00', 'grand_total' => '1090.00',
    ]);
});

it('sums full parcel fees and excludes service fees from conversion', function (): void {
    $settings = bookingPricingSettings();
    $service = new BookingPricingService(new CodPricingService);
    $parcels = [
        bookingPricingParcel(['size_category' => ParcelSize::Small]),
        bookingPricingParcel([
            'size_category' => ParcelSize::Medium,
            'is_cod' => true,
            'cod_amount' => '100.00',
            'cod_funding_mode' => CodFundingMode::Digital,
            'digital_payment_provider' => PaymentMethod::Maya,
            'digital_cod_amount' => '100.00',
        ]),
        bookingPricingParcel(['size_category' => ParcelSize::Medium]),
    ];

    $result = $service->calculatePaymentBreakdown($settings, PaymentMethod::Maya, $parcels);

    expect($result['service_fee'])->not->toHaveKey('covered_parcel_index')
        ->and($result['service_fee']['line_items'][0])->toBe(['parcel_index' => 0, 'size_category' => 'small', 'allocated_fee' => '30.00'])
        ->and(array_column($result['service_fee']['line_items'], 'allocated_fee'))->toBe(['30.00', '35.00', '35.00'])
        ->and($result['service_fee']['combined_service_fee'])->toBe('100.00')
        ->and($result['cod']['parcels'][1]['cod_conversion_fee'])->toBe('2.00')
        ->and($result['totals']['digital_due'])->toBe('202.00');
});
