@props(['parts' => [], 'total' => '', 'caption' => '', 'size' => 200])
@use('App\Support\Reports\Chart')
@use('App\Support\Reports\Fmt')
@php($arcs = Chart::arcs($parts, $size / 2 - 2, $size / 2 - 30))
<div style="width: 100%; max-width: {{ $size / 4 }}mm; aspect-ratio: 1">
<svg viewBox="{{ -$size / 2 }} {{ -$size / 2 }} {{ $size }} {{ $size }}" role="img" style="width: 100%; height: 100%">
    <circle r="{{ $size / 2 - 16 }}" fill="none" stroke="#EFE9E0" stroke-width="28" />
    @foreach ($arcs as $arc)
        <path d="{{ $arc['d'] }}" fill="{{ $arc['color'] }}" stroke="#FFFDF7" stroke-width="1.5" />
    @endforeach
    <text y="2" text-anchor="middle" font-size="26" font-weight="800" fill="#1F2523">{{ $total }}</text>
    <text y="22" text-anchor="middle" font-size="11" font-weight="600" fill="#5B6461">{{ $caption }}</text>
</svg>
</div>
