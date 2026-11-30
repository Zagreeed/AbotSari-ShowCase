@use('App\Support\Reports\Chart')
<div class="grid g4">
    <div class="tile"><span class="k">Bookings</span><span class="v">{{ $d['total'] }}</span></div>
    <div class="tile"><span class="k">Busiest hour</span><span class="v" style="font-size: 13pt">{{ $d['busiest_hour'] ?? '–' }}</span></div>
    <div class="tile" style="grid-column: span 2"><span class="k">Peak</span><span class="v" style="font-size: 13pt">{{ $d['peak'] ?? 'No bookings yet' }}</span></div>
</div>
<div class="heat">
    <span class="lab"></span>
    @for ($h = 0; $h < 24; $h++)<span class="lab" style="justify-items: center">{{ $h % 3 === 0 ? (($h % 12 ?: 12).($h < 12 ? 'a' : 'p')) : '' }}</span>@endfor
    <span class="lab" style="justify-items: end">All</span>
    @foreach ($d['rows'] as $row)
        <span class="lab">{{ $row['label'] }}</span>
        @foreach ($row['cells'] as $cell)<span style="background: {{ $cell['fill'] }}; color: {{ $cell['ink'] }}">{{ $cell['value'] ?: '' }}</span>@endforeach
        <span class="lab" style="justify-items: end; color: #1F2523">{{ number_format($row['total']) }}</span>
    @endforeach
    <span class="lab">All</span>
    @foreach ($d['hour_totals'] as $total)<span class="lab" style="justify-items: center; color: #1F2523">{{ $total ?: '' }}</span>@endforeach
    <span></span>
</div>
<div class="legend">
    <span>Fewer</span>@foreach (Chart::RAMP as $fill)<span class="sw" style="background: {{ $fill }}; margin: 0"></span>@endforeach<span>More bookings in that hour</span>
    @if ($d['quiet'])<span style="margin-left: auto">No bookings at all from {{ $d['quiet'] }}.</span>@endif
</div>
