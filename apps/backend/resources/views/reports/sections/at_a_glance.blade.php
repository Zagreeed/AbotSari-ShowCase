<div style="display: grid; grid-template-columns: 1fr 64mm; gap: 6mm">
    <div class="grid g4" style="align-content: start">
        @foreach ($d['tiles'] as $tile)
            <div class="tile">
                <span class="k">{{ $tile['label'] }}</span>
                <span class="v" style="font-size: 15pt">{{ $tile['value'] }}</span>
                <x-report.spark :values="$tile['values']" :color="$tile['color']" :height="84" />
                @if ($tile['note'])<span class="sub small">{{ $tile['note'] }}</span>@endif
            </div>
        @endforeach
    </div>
    <div class="grid" style="align-content: start; gap: 3mm; justify-items: center">
        <h3 style="border: 0; padding: 0; justify-self: start">Booking mix</h3>
        <x-report.donut :parts="$d['mix']" :total="$d['total']" caption="bookings" />
        <div class="legend" style="display: grid; gap: 1mm; justify-self: start">
            @foreach ($d['mix'] as $part)<span><span class="sw" style="background: {{ $part['color'] }}"></span>{{ $part['label'] }}: {{ number_format($part['value']) }}</span>@endforeach
        </div>
    </div>
</div>
@if ($d['findings'])
    <div class="grid g3">
        @foreach ($d['findings'] as $i => $finding)<div class="fnd {{ $i % 2 ? 'alt' : '' }}"><b>{{ $finding }}</b></div>@endforeach
    </div>
@endif
<p class="sub small">Each small line shows the figure per day across {{ $d['days'] }} days.</p>
