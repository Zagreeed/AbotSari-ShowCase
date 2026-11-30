<div class="grid g2">
    @foreach (['shoppers' => ['Online Shoppers', '#00685A'], 'stores' => ['Approved stores', '#C64922']] as $key => [$label, $color])
        <div class="tile">
            <span class="k">{{ $label }}</span>
            <span class="v">{{ $d[$key]['total'] }}</span>
            <span class="chg up">+{{ $d[$key]['new'] }} in the period</span>
            @if ($page['format'] !== 'table')
                <x-report.spark :values="$d[$key]['values']" :color="$color" :height="60" />
                <div class="sub small" style="display: flex; justify-content: space-between"><span>{{ $d['first'] }}</span><span>running total</span><span>{{ $d['last'] }}</span></div>
            @endif
        </div>
    @endforeach
</div>
@if ($d['network'])<p class="sub small">Shoppers and approved stores count the whole network: shoppers have no location of their own.</p>@endif
@if ($page['format'] !== 'chart')
    <h3>Stores by stage{{ $d['network'] ? ', in the report\'s place' : '' }}</h3>
    <table>
        <tr><th>Stage</th><th class="n">Stores</th></tr>
        @foreach ($d['stages'] as [$label, $count])<tr><td>{{ $label }}</td><td class="n">{{ number_format($count) }}</td></tr>@endforeach
    </table>
@endif
