<?php

use App\Support\Money;

it('parses and formats money without floating point conversion', function (): void {
    expect(Money::toCents('0'))->toBe(0)
        ->and(Money::toCents('12.3'))->toBe(1230)
        ->and(Money::toCents('0012.30'))->toBe(1230)
        ->and(Money::formatCents(0))->toBe('0.00')
        ->and(Money::formatCents(1230))->toBe('12.30')
        ->and(Money::formatCents(100000))->toBe('1000.00');
});

it('rejects malformed decimal money', function (string $amount): void {
    expect(fn (): int => Money::toCents($amount))->toThrow(InvalidArgumentException::class);
})->with(['', ' ', '.50', '1.', '1.234', '1,000.00', '-1.00', '+1.00', '1e2', 'abc']);
