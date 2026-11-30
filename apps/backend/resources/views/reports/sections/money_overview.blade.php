<p class="lead">Four kinds of money, each its own figure. They are never added together.</p>
<div class="grid g2">
    @foreach ($d['cards'] as $card)
        <div class="card4" style="--c: {{ $card['tone'] }}">
            <span class="k" style="font-weight: 800">{{ $card['title'] }}</span>
            <span class="v">{{ $card['value'] }}</span>
            @foreach ($card['lines'] as [$label, $value])<div class="kv"><span>{{ $label }}</span><b>{{ $value }}</b></div>@endforeach
            <span class="sub small">{{ $card['what'] }}</span>
        </div>
    @endforeach
</div>
@if ($d['plans'])
    <h3>Credit sales by plan</h3>
    <table>
        <tr><th>Plan</th><th class="n">Purchases</th><th class="n">Sales</th></tr>
        @foreach ($d['plans'] as $row)<tr><td style="font-weight: 700">{{ $row[0] }}</td><td class="n">{{ $row[1] }}</td><td class="n" style="font-weight: 800">{{ $row[2] }}</td></tr>@endforeach
    </table>
@endif
