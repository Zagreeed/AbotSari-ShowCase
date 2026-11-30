@if ($d['rows'] === [])
    <div class="empty">No store is on the network in this place yet.</div>
@else
    <p class="sub small">Stores {{ $d['from'] + 1 }} to {{ $d['from'] + count($d['rows']) }} of {{ $d['count'] }}, busiest first.</p>
    <table class="fixed">
        <tr><th style="width: 4%">#</th><th style="width: 18%">Store</th><th style="width: 14%">Place</th><th class="n">Bookings</th><th class="n">Before</th><th class="n">Change</th><th class="n">Completed</th><th class="n">Rating</th><th style="width: 12%">Space used</th><th class="n">Credits</th><th style="width: 15%">Flags</th></tr>
        @foreach ($d['rows'] as $i => $row)
            <tr>
                <td class="sub">{{ $d['from'] + $i + 1 }}</td>
                <td style="font-weight: 700">{{ $row['name'] }}</td>
                <td class="sub">{{ $row['place'] }}</td>
                <td class="n" style="font-weight: 800">{{ $row['bookings'] }}</td>
                <td class="n sub">{{ $row['previous'] }}</td>
                <td class="n"><span class="chg {{ $row['change']['tone'] }}">{{ $row['change']['text'] }}</span></td>
                <td class="n">{{ $row['completion'] }}</td>
                <td class="n">{{ $row['rating'] }}</td>
                <td>
                    <div style="display: grid; grid-template-columns: 1fr 9mm; gap: 1.5mm; align-items: center">
                        <div class="bar"><i style="width: {{ $row['space_value'] }}%; background: {{ $row['space_value'] >= 90 ? '#B3261E' : ($row['space_value'] >= 75 ? '#C64922' : '#2E7D6E') }}"></i></div>
                        <span class="small" style="text-align: right">{{ $row['space'] }}</span>
                    </div>
                </td>
                <td class="n">{{ $row['credits'] }}</td>
                <td>@foreach ($row['flags'] as $flag)<span class="pill {{ $flag === 'Not listed' ? '' : 'bad' }}">{{ $flag }}</span>@endforeach</td>
            </tr>
        @endforeach
    </table>
@endif
