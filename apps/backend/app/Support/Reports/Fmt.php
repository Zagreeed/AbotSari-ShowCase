<?php

namespace App\Support\Reports;

use Carbon\CarbonImmutable;

/** How report pages write numbers, money and dates: whole pesos where exact, Manila days. */
final class Fmt
{
    public static function count(int|float|null $value): string
    {
        if ($value === null) {
            return '–';
        }

        return number_format((float) $value, is_float($value) && floor($value) != $value ? 1 : 0);
    }

    /** A peso amount from the API's decimal string; centavos only when there are some. */
    public static function peso(string|int|float|null $amount): string
    {
        $value = (float) ($amount ?? 0);

        return '₱'.number_format($value, fmod($value, 1.0) == 0.0 ? 0 : 2);
    }

    /** A short label for chart axes: 1.2k, 3.4M. */
    public static function short(float $value): string
    {
        $trim = fn (float $v): string => rtrim(rtrim(number_format($v, 1), '0'), '.');

        return match (true) {
            $value >= 1_000_000 => $trim($value / 1_000_000).'M',
            $value >= 1_000 => $trim($value / 1_000).'k',
            default => $trim($value),
        };
    }

    public static function percent(int|float $part, int|float $whole): string
    {
        return $whole <= 0 ? '–' : round($part * 100 / $whole).'%';
    }

    /** @return array{text: string, tone: string} the change from `previous` as a signed percent; tone is up, down, flat or new */
    public static function change(float $current, float $previous): array
    {
        if ($previous == 0.0) {
            return $current == 0.0 ? ['text' => '–', 'tone' => 'flat'] : ['text' => 'new', 'tone' => 'new'];
        }
        $pct = (int) round(($current - $previous) * 100 / $previous);

        return match (true) {
            $pct > 0 => ['text' => '+'.$pct.'%', 'tone' => 'up'],
            $pct < 0 => ['text' => $pct.'%', 'tone' => 'down'],
            default => ['text' => '0%', 'tone' => 'flat'],
        };
    }

    /** "1 to 30 October 2026", "28 September to 4 October 2026", "1 Dec 2025 to 31 Jan 2026". */
    public static function span(string $from, string $to): string
    {
        $a = CarbonImmutable::parse($from);
        $b = CarbonImmutable::parse($to);

        return match (true) {
            $a->isSameDay($b) => $a->format('j F Y'),
            $a->year !== $b->year => $a->format('j M Y').' to '.$b->format('j M Y'),
            $a->month === $b->month => $a->format('j').' to '.$b->format('j F Y'),
            default => $a->format('j F').' to '.$b->format('j F Y'),
        };
    }

    public static function day(string $date): string
    {
        return CarbonImmutable::parse($date)->format('j M');
    }
}
