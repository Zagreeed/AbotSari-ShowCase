@if ($d['top'])
    @php($c = $d['capacity'])
    <div class="grid g3">
        <div class="tile"><span class="k">Space in use, now</span><span class="v">{{ $d['percent'] }}</span><span class="sub small">{{ number_format($c['held'] + $c['reserved']) }} of {{ number_format($c['maximum']) }} parcel spaces</span></div>
        <div class="tile"><span class="k">Free spaces</span><span class="v">{{ number_format($c['free']) }}</span></div>
        <div class="tile"><span class="k">Listed stores</span><span class="v">{{ $d['stores'] }}</span></div>
    </div>
    <div class="bar" style="height: 6mm; display: flex">
        @if ($c['maximum'] > 0)
            <i style="width: {{ round($c['held'] / $c['maximum'] * 100, 1) }}%; background: #00574B"></i><i style="width: {{ round($c['reserved'] / $c['maximum'] * 100, 1) }}%; background: #A9CFC5"></i>
        @endif
    </div>
    <div class="legend"><span><span class="sw" style="background: #00574B"></span>Held: {{ number_format($c['held']) }}</span><span><span class="sw" style="background: #A9CFC5"></span>Reserved: {{ number_format($c['reserved']) }}</span><span><span class="sw" style="background: #EFE9E0"></span>Free: {{ number_format($c['free']) }}</span></div>
    @if ($page['format'] !== 'table')
        <h3>Stores by how full they are</h3>
        <x-report.hbars :rows="$d['bands']" />
    @endif
@endif
@if ($d['rows'])
    <h3>{{ $d['top'] ? 'Fullest stores' : 'Stores, fullest first' }}</h3>
    <table>
        <tr><th>Store</th><th>Barangay</th><th class="n">Held + reserved</th><th class="n">Space</th><th class="n">Full</th></tr>
        @foreach ($d['rows'] as $row)<tr><td style="font-weight: 700">{{ $row[0] }}</td><td>{{ $row[1] }}</td><td class="n">{{ $row[2] }}</td><td class="n">{{ $row[3] }}</td><td class="n" style="font-weight: 800">{{ $row[4] }}</td></tr>@endforeach
    </table>
@endif
