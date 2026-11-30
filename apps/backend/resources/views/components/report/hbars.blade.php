@props(['rows' => [], 'money' => false])
@use('App\Support\Reports\Chart')
@use('App\Support\Reports\Fmt')
{{-- rows: list of [label, value, color] --}}
@php($max = max([1, ...array_map(fn (array $r): float => (float) $r[1], $rows)]))
<table>
    @foreach ($rows as [$label, $value, $color])
        <tr>
            <td style="width: 38%; font-weight: 700">{{ $label }}</td>
            <td><div class="bar"><i style="width: {{ round((float) $value / $max * 100, 1) }}%; background: {{ $color }}"></i></div></td>
            <td class="n" style="width: 18%; font-weight: 800">{{ $money ? Fmt::peso($value) : Fmt::count($value) }}</td>
        </tr>
    @endforeach
</table>
