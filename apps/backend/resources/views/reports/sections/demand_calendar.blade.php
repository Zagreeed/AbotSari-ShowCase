@use('App\Support\Reports\Chart')
<div class="grid {{ count($d['months']) > 1 ? 'g2' : '' }}" style="align-items: start; {{ count($d['months']) > 1 ? '' : 'max-width: 130mm' }}">
    @foreach ($d['months'] as $month)
        <div class="grid" style="gap: 1.5mm">
            <h3 style="border: 0; padding: 0">{{ $month['name'] }}</h3>
            <div class="cal">
                @foreach (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as $w)<span class="h">{{ $w }}</span>@endforeach
                @foreach ($month['weeks'] as $week)
                    @foreach ($week as $cell)
                        @if ($cell === null)<span></span>@else<span style="background: {{ $cell['fill'] }}; color: {{ $cell['ink'] }}"><small>{{ $cell['day'] }}</small>{{ $cell['count'] ?? '' }}</span>@endif
                    @endforeach
                @endforeach
            </div>
        </div>
    @endforeach
</div>
@if ($d['weekdays'])
    <h3>Each weekday by type, across the period</h3>
    <table>
        <tr><th>Weekday</th>@foreach (Chart::TYPES as [$label, $color])<th class="n"><span class="sw" style="background: {{ $color }}"></span>{{ $label }}</th>@endforeach<th class="n">All</th></tr>
        @foreach ($d['weekdays'] as $row)
            <tr><td style="font-weight: 700">{{ $row['label'] }}</td>@foreach ($row['values'] as $v)<td class="n">{{ number_format($v) }}</td>@endforeach<td class="n" style="font-weight: 800">{{ number_format(array_sum($row['values'])) }}</td></tr>
        @endforeach
    </table>
@endif
<div class="legend"><span>Fewer</span>@foreach (Chart::RAMP as $fill)<span class="sw" style="background: {{ $fill }}; margin: 0"></span>@endforeach<span>More bookings that day. Days outside the period are blank.</span></div>
