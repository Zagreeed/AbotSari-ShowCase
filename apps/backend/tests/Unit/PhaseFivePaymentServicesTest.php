<?php

use App\Exceptions\BusinessRuleException;
use App\Models\Parcel;
use App\Services\Payment\ActualCodAdjustmentCalculator;
use App\Services\Payment\PaymentReferenceFingerprint;
use Tests\TestCase;

uses(TestCase::class);

it('canonicalizes references by trimming collapsing whitespace and case folding while preserving punctuation', function () {
    $service = app(PaymentReferenceFingerprint::class);

    expect($service->canonicalize("  AbC\t  123-XY!  "))->toBe('abc 123-xy!')
        ->and($service->fingerprint(' ABC  123-XY! '))->toBe($service->fingerprint('abc 123-xy!'))
        ->and($service->fingerprint('abc123-xy!'))->not->toBe($service->fingerprint('abc 123-xy!'));
});

it('calculates actual COD mixed-funding deltas with whole-peso fee rounding', function () {
    $parcel = new Parcel([
        'cod_amount' => '100.00',
        'digital_payment_provider' => 'gcash',
        'digital_cod_amount' => '50.00',
        'cash_cod_amount' => '50.00',
        'cod_conversion_rate' => '2.25',
        'cod_conversion_fee' => '2.00',
    ]);
    // 50.01 x 2.25% = 1.125225, up to 2.00: the same fee the original 50.00 was priced at.
    $result = app(ActualCodAdjustmentCalculator::class)->calculate($parcel, '100.01', '50.01', '50.00');
    expect($result['conversion_fee_cents'])->toBe(200)
        ->and($result['deltas'])->toBe(['cash_principal' => 0, 'digital_principal' => 1, 'conversion_fee' => 0]);

    // 100.00 x 2.25% = 2.25, up to 3.00: one peso more than the original.
    $grown = app(ActualCodAdjustmentCalculator::class)->calculate($parcel, '150.00', '100.00', '50.00');
    expect($grown['deltas']['conversion_fee'])->toBe(100);
});

it('rejects revised COD portions that do not equal the actual amount', function () {
    $parcel = new Parcel([
        'cod_amount' => '100.00', 'digital_payment_provider' => 'gcash',
        'digital_cod_amount' => '100.00', 'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '2.00', 'cod_conversion_fee' => '2.00',
    ]);

    expect(fn () => app(ActualCodAdjustmentCalculator::class)->calculate($parcel, '101.00', '100.00', '0.00'))
        ->toThrow(BusinessRuleException::class);
});
