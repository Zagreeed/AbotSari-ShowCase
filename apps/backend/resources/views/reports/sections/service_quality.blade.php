<div class="grid g4">
    <div class="tile"><span class="k">Average rating</span><span class="v">{{ $d['average'] }}</span><span class="sub small">visible ratings only</span></div>
    <div class="tile"><span class="k">Ratings left</span><span class="v">{{ $d['total'] }}</span></div>
    <div class="tile"><span class="k">Hidden by review</span><span class="v">{{ $d['hidden'] }}</span></div>
    <div class="tile"><span class="k">Low (1 or 2 stars)</span><span class="v">{{ $d['low'] }}</span><span class="sub small">{{ $d['low_share'] }} of ratings</span></div>
</div>
@if ($page['format'] !== 'table')
    <h3>Ratings by score</h3>
    <x-report.hbars :rows="array_map(fn ($s) => [$s['label'], $s['value'], $s['color']], $d['scores'])" />
@endif
@if ($page['format'] !== 'chart')
    <h3>Stores with the most low ratings</h3>
    @if ($d['stores'])
        <table>
            <tr><th>Store</th><th>Barangay</th><th class="n">Low ratings</th><th class="n">Average</th></tr>
            @foreach ($d['stores'] as $row)<tr><td style="font-weight: 700">{{ $row[0] }}</td><td>{{ $row[1] }}</td><td class="n" style="font-weight: 800">{{ $row[2] }}</td><td class="n">{{ $row[3] }}</td></tr>@endforeach
        </table>
    @else
        <p class="sub">No store had a low rating in this period.</p>
    @endif
@endif
