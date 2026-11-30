<table>
    <tr><th>{{ $child }}</th><th class="n">Stores</th><th class="n">Listed</th><th class="n">Bookings</th>@if ($compare)<th class="n">Change</th>@endif<th class="n">Shoppers</th><th class="n">Credit sales</th></tr>
    @forelse ($rows as $row)
        <tr>
            <td style="font-weight: 700"><span class="sw" style="background: {{ $row['fill'] }}"></span>{{ $row['name'] }}</td>
            <td class="n">{{ $row['stores'] }}</td>
            <td class="n">{{ $row['listed'] }}</td>
            <td class="n" style="font-weight: 800">{{ $row['bookings_text'] }}</td>
            @if ($compare)<td class="n"><span class="chg {{ $row['change']['tone'] }}">{{ $row['change']['text'] }}</span></td>@endif
            <td class="n">{{ $row['shoppers'] }}</td>
            <td class="n">{{ $row['sales'] }}</td>
        </tr>
    @empty
        <tr><td colspan="7" class="sub">Nothing in this place yet.</td></tr>
    @endforelse
</table>
