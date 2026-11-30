@if ($d['empty'])
    <div class="empty">Nothing stood out in this period: no store was near full, no On-Demand request went unanswered, and no area or booking type moved enough to flag.</div>
@endif
@foreach ($d['items'] as $i => $item)
    <div class="fnd {{ $i % 2 ? 'alt' : '' }}">
        <div style="display: grid; grid-template-columns: 1fr 48mm; gap: 5mm; align-items: center">
            <div style="display: grid; gap: 1.2mm">
                <b style="font-size: 11.5pt">{{ $item['headline'] }}</b>
                <span>{{ $item['detail'] }}</span>
                @if ($item['names'])<span class="small"><b>Stores:</b> {{ implode(', ', $item['names']) }}</span>@endif
            </div>
            <x-report.spark :values="$item['values']" color="#C64922" :width="200" :height="56" />
        </div>
        @if ($item['why'])<div><b>Why it matters:</b> {{ $item['why'] }}</div>@endif
        @if ($item['recommendation'])<div><b>Recommendation:</b> {{ $item['recommendation'] }}</div>@endif
    </div>
@endforeach
