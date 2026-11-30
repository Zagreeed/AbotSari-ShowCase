@props(['labels' => [], 'series' => [], 'line' => null, 'width' => 1000, 'height' => 300, 'money' => false, 'fit' => 16])
@use('App\Support\Reports\Chart')
@use('App\Support\Reports\Fmt')
@php
    $n = count($labels);
    $totals = array_map(fn (int $i): float => array_sum(array_map(fn (array $s): float => (float) ($s['values'][$i] ?? 0), $series)), range(0, max(0, $n - 1)));
    $max = Chart::niceMax(max([0, ...$totals, ...($line ?? [])]));
    [$left, $right, $top, $bottom] = [52, 6, 10, 26];
    $plotW = $width - $left - $right;
    $plotH = $height - $top - $bottom;
    $slot = $n > 0 ? $plotW / $n : $plotW;
    $barW = max(1, $slot * 0.72);
    $every = Chart::every($n, $fit);
    $y = fn (float $v): float => round($top + $plotH - $v / $max * $plotH, 1);
    $label = fn (float $v): string => ($money ? '₱' : '').Fmt::short($v);
@endphp
{{-- A box with its own height: an auto-height SVG makes Chrome add a blank printed page. --}}
<div style="aspect-ratio: {{ $width }} / {{ $height }}">
<svg viewBox="0 0 {{ $width }} {{ $height }}" role="img" style="width: 100%; height: 100%">
    @foreach (Chart::ticks($max) as $tick)
        <line x1="{{ $left }}" x2="{{ $width - $right }}" y1="{{ $y($tick) }}" y2="{{ $y($tick) }}" stroke="{{ $tick == 0 ? '#1F2523' : '#E5DED2' }}" stroke-width="{{ $tick == 0 ? 1.2 : 1 }}" />
        <text x="{{ $left - 6 }}" y="{{ $y($tick) + 4 }}" text-anchor="end" font-size="11" fill="#5B6461">{{ $label($tick) }}</text>
    @endforeach
    @for ($i = 0; $i < $n; $i++)
        @php($base = 0.0)
        @foreach ($series as $s)
            @php($v = (float) ($s['values'][$i] ?? 0))
            @if ($v > 0)
                <rect x="{{ round($left + $i * $slot + ($slot - $barW) / 2, 1) }}" y="{{ $y($base + $v) }}" width="{{ round($barW, 1) }}" height="{{ round($y($base) - $y($base + $v), 1) }}" fill="{{ $s['color'] }}" />
            @endif
            @php($base += $v)
        @endforeach
        @if ($i % $every === 0)
            <text x="{{ round($left + $i * $slot + $slot / 2, 1) }}" y="{{ $height - 8 }}" text-anchor="middle" font-size="11" fill="#5B6461">{{ $labels[$i] }}</text>
        @endif
    @endfor
    @if ($line)
        @php($points = [])
        @foreach ($line as $i => $v)
            @php($points[] = round($left + $i * $slot + $slot / 2, 1).','.$y((float) $v))
        @endforeach
        <polyline points="{{ implode(' ', $points) }}" fill="none" stroke="#1F2523" stroke-width="1.6" stroke-dasharray="5 4" />
    @endif
</svg>
</div>
