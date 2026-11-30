@props(['values' => [], 'color' => '#00685A', 'width' => 160, 'height' => 36, 'max' => null, 'dashed' => false])
@use('App\Support\Reports\Chart')
@use('App\Support\Reports\Fmt')
@php($values = array_values($values))
@if (count($values) > 0)
    <svg viewBox="0 0 {{ $width }} {{ $height }}" preserveAspectRatio="none" style="height: {{ $height / 4 }}mm" role="img">
        @unless ($dashed)
            <path d="{{ Chart::area($values, $width, $height - 2, $max) }}" fill="{{ $color }}" fill-opacity=".14" />
        @endunless
        <path d="{{ Chart::line($values, $width, $height - 2, $max) }}" fill="none" stroke="{{ $color }}" stroke-width="1.8" @if ($dashed) stroke-dasharray="4 3" @endif vector-effect="non-scaling-stroke" />
    </svg>
@endif
