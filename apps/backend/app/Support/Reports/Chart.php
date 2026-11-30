<?php

namespace App\Support\Reports;

/**
 * Geometry for the report's SVG charts: rounded scales, point paths, donut arcs and the shading
 * ramp. The Blade components under components/report draw with these and escape every label.
 */
final class Chart
{
    /** Booking types, coloured as the console colours them. */
    public const TYPES = ['walk_in' => ['Walk-in', '#00685A'], 'pre_scheduled' => ['Pre-scheduled', '#8D6414'], 'on_demand' => ['On-Demand', '#DE562A']];

    /** Credit plans by price rank: the cheapest amber, then teal, then orange; any more stay grey. */
    public const PLANS = ['#D99A2B', '#008A73', '#C64922'];

    /** The map and heatmap ramp: none, then four steps of teal. */
    public const RAMP = ['#EFE9E0', '#E4EFEB', '#A9CFC5', '#2E7D6E', '#00574B'];

    /**
     * A round top for an axis of four equal steps, each a round number (and a whole one unless
     * `whole` is false): 11 to 12, 43 to 60, 1280 to 1600.
     */
    public static function niceMax(float $max, bool $whole = true): float
    {
        if ($max <= 0) {
            return 4;
        }
        $raw = $max / 4;
        $magnitude = 10 ** floor(log10($raw));
        foreach ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] as $m) {
            $step = $m * $magnitude;
            if ($step >= $raw && (! $whole || $step >= 1 && floor($step) == $step)) {
                return $step * 4;
            }
        }

        return max(4, ceil($raw) * 4);
    }

    /** @return list<float> evenly spaced ticks from 0 to `max` */
    public static function ticks(float $max, int $count = 4): array
    {
        return array_map(fn (int $i): float => $max * $i / $count, range(0, $count));
    }

    /** One of the five ramp colours for a share of the largest value; zero keeps the "none" shade. */
    public static function shade(float $value, float $max): string
    {
        if ($value <= 0 || $max <= 0) {
            return self::RAMP[0];
        }

        return self::RAMP[min(4, 1 + (int) floor($value / $max * 3.999))];
    }

    /** Light ramp steps take dark text, dark steps white. */
    public static function inkOn(string $fill): string
    {
        return in_array($fill, [self::RAMP[3], self::RAMP[4]], true) ? '#FFFFFF' : '#1F2523';
    }

    /**
     * A path through `values` across a w by h box (y grows down) on a shared `max`.
     *
     * @param  list<float|int>  $values
     */
    public static function line(array $values, float $w, float $h, ?float $max = null): string
    {
        $values = array_values($values);
        $n = count($values);
        if ($n === 0) {
            return '';
        }
        $max ??= max([1, ...$values]);
        $points = [];
        foreach ($values as $i => $v) {
            $x = $n === 1 ? $w / 2 : $i * $w / ($n - 1);
            $points[] = round($x, 1).','.round($h - ($v / $max) * $h, 1);
        }

        return 'M'.implode(' L', $points);
    }

    /** The same path closed down to the baseline, for an area fill. */
    public static function area(array $values, float $w, float $h, ?float $max = null): string
    {
        $path = self::line($values, $w, $h, $max);

        return $path === '' ? '' : $path.' L'.round($w, 1).','.$h.' L0,'.$h.' Z';
    }

    /** Show every k-th label so at most `fit` print along an axis. */
    public static function every(int $count, int $fit): int
    {
        return max(1, (int) ceil($count / max(1, $fit)));
    }

    /**
     * Donut arcs for parts of a whole, clockwise from 12 o'clock.
     *
     * @param  list<array{value: float|int, color: string}>  $parts
     * @return list<array{d: string, color: string}>
     */
    public static function arcs(array $parts, float $r, float $inner): array
    {
        $total = array_sum(array_column($parts, 'value'));
        if ($total <= 0) {
            return [];
        }
        $point = fn (float $a, float $radius): string => round($radius * cos($a), 2).','.round($radius * sin($a), 2);
        $arcs = [];
        $angle = -M_PI / 2;
        foreach ($parts as $part) {
            if ($part['value'] <= 0) {
                continue;
            }
            $sweep = $part['value'] / $total * 2 * M_PI;
            // A whole circle can't be drawn as one arc, so a lone part stops a hair short.
            $end = $angle + min($sweep, 2 * M_PI - 0.0001);
            $large = $sweep > M_PI ? 1 : 0;
            $arcs[] = [
                'd' => 'M'.$point($angle, $r).' A'.$r.','.$r.' 0 '.$large.' 1 '.$point($end, $r)
                    .' L'.$point($end, $inner).' A'.$inner.','.$inner.' 0 '.$large.' 0 '.$point($angle, $inner).' Z',
                'color' => $part['color'],
            ];
            $angle += $sweep;
        }

        return $arcs;
    }
}
