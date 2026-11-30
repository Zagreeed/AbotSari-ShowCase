<div class="grid g3">
    <div class="tile"><span class="k">Credit sales</span><span class="v">{{ $d['total'] }}</span>@if ($d['change'])<span class="sub small">{{ $d['change'] }}</span>@endif</div>
    <div class="tile"><span class="k">Purchases</span><span class="v">{{ $d['purchases'] }}</span></div>
    <div class="tile"><span class="k">Plans bought</span><span class="v">{{ count($d['plans']) }}</span></div>
</div>
@if ($d['chart'])
    <x-report.columns :labels="$d['labels']" :series="$d['series']" :width="1100" :height="$d['table'] ? 240 : 330" :money="true" :fit="20" />
    <div class="legend">@foreach ($d['series'] as $s)<span><span class="sw" style="background: {{ $s['color'] }}"></span>{{ $s['label'] }}</span>@endforeach</div>
@endif
@if ($d['table'])
    <table>
        <tr><th>Plan</th><th class="n">Purchases</th><th class="n">Sales</th><th class="n">Share</th></tr>
        @forelse ($d['plans'] as $plan)
            <tr><td style="font-weight: 700"><span class="sw" style="background: {{ $plan['color'] }}"></span>{{ $plan['name'] }}</td><td class="n">{{ $plan['purchases'] }}</td><td class="n" style="font-weight: 800">{{ $plan['total'] }}</td><td class="n">{{ $plan['share'] }}</td></tr>
        @empty
            <tr><td colspan="4" class="sub">No credits were bought in this period.</td></tr>
        @endforelse
    </table>
@endif
