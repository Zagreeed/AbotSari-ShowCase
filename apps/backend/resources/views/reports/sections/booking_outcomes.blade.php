@php($chart = $page['format'] !== 'table')
@php($table = $page['format'] !== 'chart')
<div style="display: grid; grid-template-columns: {{ $chart ? '62mm 1fr' : '1fr' }}; gap: 8mm; align-items: center">
    @if ($chart)<x-report.donut :parts="$d['parts']" :total="$d['total']" caption="bookings" :size="240" />@endif
    @if ($table)
        <table>
            <tr><th>Where the booking stands</th><th class="n">Bookings</th><th class="n">Share</th></tr>
            @foreach ($d['parts'] as $part)<tr><td><span class="sw" style="background: {{ $part['color'] }}"></span>{{ $part['label'] }}</td><td class="n">{{ number_format($part['value']) }}</td><td class="n">{{ $part['share'] }}</td></tr>@endforeach
            <tr class="total"><td>All bookings</td><td class="n">{{ $d['total'] }}</td><td class="n"></td></tr>
        </table>
    @else
        <div class="legend" style="display: grid; gap: 1.5mm">@foreach ($d['parts'] as $part)<span><span class="sw" style="background: {{ $part['color'] }}"></span>{{ $part['label'] }}: {{ number_format($part['value']) }} ({{ $part['share'] }})</span>@endforeach</div>
    @endif
</div>
<p class="sub small">Each booking requested in the period, by where it stands when the report is made.</p>
