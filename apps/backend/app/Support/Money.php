<?php

namespace App\Support;

use InvalidArgumentException;

final class Money
{
    public static function toCents(string $amount): int
    {
        if (preg_match('/^\d+(?:\.\d{1,2})?$/D', $amount) !== 1) {
            throw new InvalidArgumentException('Money must be a non-negative decimal with at most two fractional digits.');
        }

        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');
        $whole = ltrim($whole, '0') ?: '0';
        $fractionCents = (int) str_pad($fraction, 2, '0');
        $maximumWhole = (string) intdiv(PHP_INT_MAX, 100);

        if (strlen($whole) > strlen($maximumWhole)
            || (strlen($whole) === strlen($maximumWhole) && strcmp($whole, $maximumWhole) > 0)
            || ($whole === $maximumWhole && $fractionCents > PHP_INT_MAX % 100)) {
            throw new InvalidArgumentException('Money exceeds the supported integer-centavo range.');
        }

        return ((int) $whole * 100) + $fractionCents;
    }

    public static function formatCents(int $cents): string
    {
        if ($cents < 0) {
            throw new InvalidArgumentException('Money centavos must be non-negative.');
        }

        return intdiv($cents, 100).'.'.str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);
    }

    public static function formatSignedCents(int $cents): string
    {
        return ($cents < 0 ? '-' : '').self::formatCents(abs($cents));
    }
}
