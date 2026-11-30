@use('App\Support\Reports\Chart')
@if ($d['kind'] === 'chart')
    <div class="grid g4">
        <div class="tile"><span class="k">Bookings</span><span class="v">{{ $d['total'] }}</span>@if ($d['change'])<span class="sub small">{{ $d['change'] }}</span>@endif</div>
        <div class="tile"><span class="k">A day on average</span><span class="v">{{ $d['average'] }}</span></div>
        <div class="tile" style="grid-column: span 2"><span class="k">Busiest day</span><span class="v" style="font-size: 13pt">{{ $d['best'] ?? 'No bookings yet' }}</span></div>
    </div>
    <x-report.columns :labels="$d['labels']" :series="$d['series']" :line="$d['previous']" :width="1100" :height="330" :fit="20" />
    <div class="legend">
        @foreach ($d['series'] as $s)<span><span class="sw" style="background: {{ $s['color'] }}"></span>{{ $s['label'] }}</span>@endforeach
        @if ($d['previous'])<span><svg viewBox="0 0 20 4" style="display: inline-block; width: 6mm; height: 1.2mm"><line x1="0" x2="20" y1="2" y2="2" stroke="#1F2523" stroke-width="2" stroke-dasharray="4 3" /></svg> Previous period, all types</span>@endif
    </div>
@else
    <table>
        <tr>
            <th>Day</th>
            @foreach (Chart::TYPES as [$label, $color])<th class="n"><span class="sw" style="background: {{ $color }}"></span>{{ $label }}</th>@endforeach
            <th class="n">All</th>
            @if ($d['compare'])<th class="n">Same day before</th>@endif
        </tr>
        @foreach ($d['rows'] as $row)
            <tr>
                <td style="font-weight: 700">{{ $row[0] }}</td><td class="n">{{ $row[1] }}</td><td class="n">{{ $row[2] }}</td><td class="n">{{ $row[3] }}</td>
                <td class="n" style="font-weight: 800">{{ $row[4] }}</td>
                @if ($d['compare'])<td class="n sub">{{ $row[5] }}</td>@endif
            </tr>
        @endforeach
    </table>
@endif
