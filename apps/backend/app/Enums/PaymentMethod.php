<?php

namespace App\Enums;

/**
 * Cash, GCash or Maya: the only ways money moves in AbotSari (PRODUCT.md). Every digital rule
 * reads `digital()` rather than naming wallets.
 */
enum PaymentMethod: string
{
    case Cash = 'cash';
    case Gcash = 'gcash';
    case Maya = 'maya';

    public function isDigital(): bool
    {
        return $this !== self::Cash;
    }

    /** @return list<self> */
    public static function digital(): array
    {
        return array_values(array_filter(self::cases(), fn (self $method): bool => $method->isDigital()));
    }

    /** @return list<string> */
    public static function digitalValues(): array
    {
        return array_map(fn (self $method): string => $method->value, self::digital());
    }

    public function label(): string
    {
        return match ($this) {
            self::Cash => 'Cash',
            self::Gcash => 'GCash',
            self::Maya => 'Maya',
        };
    }
}
