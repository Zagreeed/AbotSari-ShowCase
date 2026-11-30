<div class="grid g3">
    @foreach ($d['tiles'] as $tile)
        <div class="tile">
            <span class="k">{{ $tile['label'] }}</span>
            <span class="v">{{ $tile['value'] }}</span>
            @if ($tile['change'])<span class="chg {{ $tile['change']['tone'] }}">{{ $tile['change']['text'] }}</span>@endif
            @if ($tile['note'])<span class="sub small">{{ $tile['note'] }}</span>@endif
        </div>
    @endforeach
</div>
<div class="tot"><span>Bookings completed</span><span class="d"></span><b>{{ $d['completed'] }}</b></div>
<h3>Bookings by type</h3>
<table>
    <tr><th>Type</th><th class="n">Bookings</th><th class="n">Share</th><th style="width: 45%"></th></tr>
    @foreach ($d['types'] as $type)
        <tr>
            <td><span class="sw" style="background: {{ $type['color'] }}"></span>{{ $type['label'] }}</td>
            <td class="n">{{ number_format($type['value']) }}</td>
            <td class="n">{{ $type['share'] }}</td>
            <td><div class="bar"><i style="width: {{ (int) $type['share'] }}%; background: {{ $type['color'] }}"></i></div></td>
        </tr>
    @endforeach
</table>
