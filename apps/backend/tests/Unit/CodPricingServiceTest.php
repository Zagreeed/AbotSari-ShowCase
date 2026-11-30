<?php

use App\Enums\CodFundingMode;
use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\StoreSetting;
use App\Services\Booking\CodPricingService;

function phaseTwoSettings(array $overrides = []): StoreSetting
{
    return new StoreSetting([
        'digital_cod_prefunding_enabled' => true,
        'cod_conversion_enabled' => true,
        'cod_conversion_rate' => '2.00',
        'max_digital_cod_amount' => '50000.00',
        'mixed_cod_funding_enabled' => true,
        ...$overrides,
    ]);
}

function phaseTwoParcel(array $overrides = []): array
{
    return [
        'is_cod' => true,
        'cod_amount' => '1000.00',
        'cod_funding_mode' => CodFundingMode::Digital,
        'digital_payment_provider' => PaymentMethod::Gcash,
        'digital_cod_amount' => '1000.00',
        'cash_cod_amount' => '0.00',
        ...$overrides,
    ];
}

function expectPhaseTwoRule(string $code, Closure $calculation): void
{
    try {
        $calculation();
        test()->fail("Expected {$code}.");
    } catch (BusinessRuleException $exception) {
        expect($exception->errorCode)->toBe($code)
            ->and($exception->status)->toBe(422);
    }
}

it('prices non-COD, full-cash, full-digital, and mixed parcels position-stably', function (): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings(), [
        2 => phaseTwoParcel([
            'is_cod' => false,
            'cod_amount' => '0.00',
            'cod_funding_mode' => CodFundingMode::None,
            'digital_payment_provider' => null,
            'digital_cod_amount' => '0.00',
            'cash_cod_amount' => '0.00',
        ]),
        4 => phaseTwoParcel([
            'cod_funding_mode' => CodFundingMode::Cash,
            'digital_payment_provider' => null,
            'digital_cod_amount' => '0.00',
            'cash_cod_amount' => '1000.00',
        ]),
        6 => phaseTwoParcel(),
        8 => phaseTwoParcel([
            'cod_funding_mode' => CodFundingMode::Mixed,
            'digital_cod_amount' => '600.00',
            'cash_cod_amount' => '400.00',
        ]),
    ]);

    expect(array_keys($result['parcels']))->toBe([2, 4, 6, 8])
        ->and($result['parcels'][2])->toMatchArray([
            'parcel_index' => 2,
            'cod_amount' => '0.00',
            'cod_funding_mode' => 'none',
            'digital_payment_provider' => null,
            'digital_cod_amount' => '0.00',
            'cash_cod_amount' => '0.00',
            'cod_conversion_rate' => '0.00',
            'cod_conversion_fee' => '0.00',
            'digital_expected_total' => '0.00',
            'cash_expected_total' => '0.00',
            'total_expected_amount' => '0.00',
        ])
        ->and($result['parcels'][4]['cod_conversion_fee'])->toBe('0.00')
        ->and($result['parcels'][4]['cash_expected_total'])->toBe('1000.00')
        ->and($result['parcels'][6]['cod_conversion_fee'])->toBe('20.00')
        ->and($result['parcels'][6]['digital_expected_total'])->toBe('1020.00')
        ->and($result['parcels'][8]['cod_conversion_fee'])->toBe('12.00')
        ->and($result['parcels'][8]['digital_expected_total'])->toBe('612.00')
        ->and($result['parcels'][8]['cash_expected_total'])->toBe('400.00')
        ->and($result['parcels'][8]['total_expected_amount'])->toBe('1012.00')
        ->and($result['totals'])->toBe([
            'cod_amount' => '3000.00',
            'digital_cod_amount' => '1600.00',
            'cash_cod_amount' => '1400.00',
            'cod_conversion_fee' => '32.00',
            'digital_expected_total' => '1632.00',
            'cash_expected_total' => '1400.00',
            'total_expected_amount' => '3032.00',
        ]);
});

it('uses zero effective conversion terms when conversion is disabled', function (): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings([
        'cod_conversion_enabled' => false,
        'cod_conversion_rate' => '99.99',
    ]), [phaseTwoParcel()]);

    expect($result['parcels'][0]['cod_conversion_rate'])->toBe('0.00')
        ->and($result['parcels'][0]['cod_conversion_fee'])->toBe('0.00')
        ->and($result['parcels'][0]['digital_expected_total'])->toBe('1000.00');
});

it('accepts the zero and five percent conversion-rate boundaries', function (string $rate, string $fee): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings(['cod_conversion_rate' => $rate]), [phaseTwoParcel()]);

    expect($result['parcels'][0]['cod_conversion_fee'])->toBe($fee);
})->with([
    ['0.00', '0.00'],
    ['5.00', '50.00'],
]);

it('rounds conversion fees up to the whole peso using integer arithmetic', function (string $digital, string $fee): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings(['cod_conversion_rate' => '5.00']), [phaseTwoParcel([
        'cod_amount' => $digital,
        'digital_cod_amount' => $digital,
    ])]);

    expect($result['parcels'][0]['cod_conversion_fee'])->toBe($fee);
})->with([
    ['0.09', '1.00'],
    ['20.00', '1.00'],
    ['20.01', '2.00'],
]);

it('allows the exact booking-wide digital maximum and rejects one centavo over', function (): void {
    $service = new CodPricingService;
    $settings = phaseTwoSettings(['max_digital_cod_amount' => '1000.00']);
    $parcels = [
        phaseTwoParcel(['cod_amount' => '600.00', 'digital_cod_amount' => '600.00']),
        phaseTwoParcel(['cod_amount' => '400.00', 'digital_cod_amount' => '400.00']),
    ];

    expect($service->calculate($settings, $parcels)['totals']['digital_cod_amount'])->toBe('1000.00');

    $parcels[1]['cod_amount'] = '400.01';
    $parcels[1]['digital_cod_amount'] = '400.01';
    expectPhaseTwoRule('DIGITAL_COD_MAXIMUM_EXCEEDED', fn () => $service->calculate($settings, $parcels));
});

it('rejects disabled capabilities and invalid enabled conversion rates', function (array $settings, array $parcel, string $code): void {
    expectPhaseTwoRule($code, fn () => (new CodPricingService)->calculate(phaseTwoSettings($settings), [phaseTwoParcel($parcel)]));
})->with([
    'digital disabled' => [['digital_cod_prefunding_enabled' => false], [], 'DIGITAL_COD_PREFUNDING_DISABLED'],
    'mixed disabled' => [['mixed_cod_funding_enabled' => false], ['cod_funding_mode' => CodFundingMode::Mixed, 'digital_cod_amount' => '600.00', 'cash_cod_amount' => '400.00'], 'MIXED_COD_FUNDING_DISABLED'],
    'rate above the hard limit' => [['cod_conversion_rate' => '10.01'], [], 'COD_CONVERSION_RATE_INVALID'],
]);

it('rejects invalid providers, modes, portions, and principals', function (array $parcel, string $code): void {
    expectPhaseTwoRule($code, fn () => (new CodPricingService)->calculate(phaseTwoSettings(), [phaseTwoParcel($parcel)]));
})->with([
    'legacy mode' => [['cod_funding_mode' => CodFundingMode::LegacyUnspecified, 'digital_payment_provider' => null, 'digital_cod_amount' => null, 'cash_cod_amount' => null], 'COD_FUNDING_MODE_UNSUPPORTED'],
    'unknown mode' => [['cod_funding_mode' => 'crypto'], 'COD_FUNDING_MODE_INVALID'],
    'cash provider' => [['cod_funding_mode' => CodFundingMode::Cash, 'digital_payment_provider' => PaymentMethod::Cash, 'digital_cod_amount' => '0.00', 'cash_cod_amount' => '1000.00'], 'DIGITAL_COD_PROVIDER_INVALID'],
    'cash shape' => [['cod_funding_mode' => CodFundingMode::Cash, 'digital_payment_provider' => null, 'digital_cod_amount' => '1.00', 'cash_cod_amount' => '999.00'], 'COD_FUNDING_PORTIONS_INVALID'],
    'digital shape' => [['digital_cod_amount' => '999.00', 'cash_cod_amount' => '1.00'], 'COD_FUNDING_PORTIONS_INVALID'],
    'mixed shape' => [['cod_funding_mode' => CodFundingMode::Mixed, 'digital_cod_amount' => '1000.00', 'cash_cod_amount' => '0.00'], 'COD_FUNDING_PORTIONS_INVALID'],
    'sum mismatch' => [['cod_funding_mode' => CodFundingMode::Mixed, 'digital_cod_amount' => '600.00', 'cash_cod_amount' => '399.99'], 'COD_FUNDING_TOTAL_MISMATCH'],
    'malformed principal' => [['cod_amount' => '1,000.00'], 'COD_AMOUNT_INVALID'],
    'malformed portion' => [['digital_cod_amount' => '999.999'], 'COD_AMOUNT_INVALID'],
]);

it('requires non-COD parcels to use none without provider or portions', function (array $parcel): void {
    expectPhaseTwoRule('NON_COD_FUNDING_INVALID', fn () => (new CodPricingService)->calculate(phaseTwoSettings(), [phaseTwoParcel([
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_payment_provider' => null,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        ...$parcel,
    ])]));
})->with([
    [['cod_amount' => '0.01']],
    [['cod_funding_mode' => CodFundingMode::Cash]],
    [['digital_payment_provider' => PaymentMethod::Maya]],
    [['cash_cod_amount' => '0.01']],
]);

it('prices deferred COD reimbursement from principal only', function (PaymentMethod $method, string $fee, string $total): void {
    $settings = phaseTwoSettings([
        'service_fee' => '50.00',
        'cod_conversion_rate' => '2.00',
    ]);

    $result = (new CodPricingService)->calculateDeferredReimbursement($settings, '800.00', $method);

    expect($result)->toBe([
        'currency' => 'PHP',
        'principal_amount' => '800.00',
        'conversion_enabled' => true,
        'conversion_rate' => $method === PaymentMethod::Cash ? '0.00' : '2.00',
        'conversion_fee' => $fee,
        'premium_rate' => '0.00',
        'premium_fee' => '0.00',
        'total_due' => $total,
    ]);
})->with([
    'cash excludes conversion and service fees' => [PaymentMethod::Cash, '0.00', '800.00'],
    'GCash converts principal only' => [PaymentMethod::Gcash, '16.00', '816.00'],
    'Maya converts principal only' => [PaymentMethod::Maya, '16.00', '816.00'],
]);

it('charges the deferred premium on every reimbursement method and only on top of conversion', function (PaymentMethod $method, string $conversionFee, string $total): void {
    // The premium pays for the store releasing its own cash, so it does not vary by method. The
    // conversion fee pays for wallet liquidity, so it lands on the digital methods only.
    $settings = phaseTwoSettings([
        'deferred_cod_enabled' => true,
        'deferred_cod_premium_rate' => '3.00',
        'cod_conversion_rate' => '2.00',
    ]);

    $result = (new CodPricingService)->calculateDeferredReimbursement($settings, '800.00', $method);

    expect($result['premium_rate'])->toBe('3.00')
        ->and($result['premium_fee'])->toBe('24.00')
        ->and($result['conversion_fee'])->toBe($conversionFee)
        ->and($result['principal_amount'])->toBe('800.00')
        ->and($result['total_due'])->toBe($total);
})->with([
    'cash owes principal plus premium' => [PaymentMethod::Cash, '0.00', '824.00'],
    'GCash owes principal plus conversion plus premium' => [PaymentMethod::Gcash, '16.00', '840.00'],
    'Maya owes principal plus conversion plus premium' => [PaymentMethod::Maya, '16.00', '840.00'],
]);

it('ignores the premium rate while deferred COD is disabled and rejects one above the hard limit', function (): void {
    $disabled = phaseTwoSettings(['deferred_cod_enabled' => false, 'deferred_cod_premium_rate' => '3.00']);
    expect((new CodPricingService)->calculateDeferredReimbursement($disabled, '800.00', PaymentMethod::Cash)['premium_fee'])->toBe('0.00');

    $excessive = phaseTwoSettings(['deferred_cod_enabled' => true, 'deferred_cod_premium_rate' => '10.01']);
    expect(fn () => (new CodPricingService)->calculateDeferredReimbursement($excessive, '800.00', PaymentMethod::Cash))
        ->toThrow(BusinessRuleException::class);
});

it('rounds the deferred premium up to the whole peso', function (): void {
    $settings = phaseTwoSettings(['deferred_cod_enabled' => true, 'deferred_cod_premium_rate' => '2.50']);

    // 40.00 * 2.50% = exactly 1.00; 40.04 * 2.50% = 1.001 -> 2.00; 30.00 * 2.50% = 0.75 -> 1.00
    expect((new CodPricingService)->calculateDeferredReimbursement($settings, '40.00', PaymentMethod::Cash)['premium_fee'])->toBe('1.00')
        ->and((new CodPricingService)->calculateDeferredReimbursement($settings, '40.04', PaymentMethod::Cash)['premium_fee'])->toBe('2.00')
        ->and((new CodPricingService)->calculateDeferredReimbursement($settings, '30.00', PaymentMethod::Cash)['premium_fee'])->toBe('1.00');
});

it('supports deferred reimbursement rate boundaries and whole-peso rounding', function (array $settings, string $principal, string $fee): void {
    $result = (new CodPricingService)->calculateDeferredReimbursement(
        phaseTwoSettings($settings),
        $principal,
        PaymentMethod::Gcash,
    );

    expect($result['conversion_fee'])->toBe($fee);
})->with([
    'disabled' => [['cod_conversion_enabled' => false, 'cod_conversion_rate' => '5.00'], '800.00', '0.00'],
    'zero' => [['cod_conversion_rate' => '0.00'], '800.00', '0.00'],
    'five percent' => [['cod_conversion_rate' => '5.00'], '800.00', '40.00'],
    'rounds a part peso up' => [['cod_conversion_rate' => '5.00'], '0.09', '1.00'],
    'keeps an exact peso' => [['cod_conversion_rate' => '5.00'], '20.00', '1.00'],
    'large valid principal' => [['cod_conversion_rate' => '5.00'], '9999999999.99', '500000000.00'],
]);

it('E8 two percent of 333.33 rounds up to a whole 7-peso fee', function (): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings(['cod_conversion_rate' => '2.00']), [phaseTwoParcel([
        'cod_amount' => '333.33',
        'digital_cod_amount' => '333.33',
    ])]);

    // 333.33 x 2.00% = 6.6666, up to the whole peso.
    expect($result['parcels'][0]['cod_conversion_fee'])->toBe('7.00')
        ->and($result['parcels'][0]['digital_expected_total'])->toBe('340.33');
});

it('accepts the ten percent hard-limit rate', function (): void {
    $result = (new CodPricingService)->calculate(phaseTwoSettings(['cod_conversion_rate' => '10.00']), [phaseTwoParcel()]);

    expect($result['parcels'][0]['cod_conversion_fee'])->toBe('100.00');
});
