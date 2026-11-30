<p class="lead">{{ $d['pickup_rate'] }} of the bookings requested in the period ended with the parcel picked up.</p>
<div class="funnel">
    @foreach ($d['stages'] as $stage)
        <div class="row">
            <span>{{ $stage['label'] }}</span>
            <div class="track"><i style="width: {{ max(2, $stage['width']) }}%; background: {{ $stage['color'] }}">{{ $stage['width'] >= 12 ? $stage['count'] : '' }}</i></div>
            <span style="text-align: right">{{ $stage['count'] }} <span class="sub">({{ $stage['share'] }})</span></span>
        </div>
    @endforeach
</div>
<h3>Where bookings stopped</h3>
<div class="grid g4">
    @foreach ($d['drops'] as $drop)
        <div class="tile">
            <span class="k">{{ $drop['label'] }}</span>
            <span class="v" style="font-size: 14pt">{{ number_format(array_sum(array_column($drop['parts'], 1))) }}</span>
            @foreach ($drop['parts'] as [$label, $count])<div class="kv"><span>{{ $label }}</span><b>{{ number_format($count) }}</b></div>@endforeach
        </div>
    @endforeach
</div>
