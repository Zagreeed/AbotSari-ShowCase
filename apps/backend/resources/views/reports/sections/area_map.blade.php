@use('App\Support\Reports\Chart')
@if ($d['kind'] === 'map')
    <div style="display: grid; grid-template-columns: 1.15fr 1fr; gap: 6mm">
        <div style="display: grid; gap: 2mm; align-content: start">
            @if ($d['map'])
                <div style="aspect-ratio: {{ $d['map']['width'] }} / {{ $d['map']['height'] }}; max-height: 128mm">
                <svg viewBox="0 0 {{ $d['map']['width'] }} {{ $d['map']['height'] }}" role="img" style="width: 100%; height: 100%">
                    @foreach ($d['map']['shapes'] as $shape)<path d="{{ $shape['d'] }}" fill="{{ $shape['fill'] }}" stroke="#FFFDF7" stroke-width="1" stroke-linejoin="round" />@endforeach
                    @foreach ($d['map']['dots'] as $dot)<circle cx="{{ $dot['x'] }}" cy="{{ $dot['y'] }}" r="5" fill="{{ $dot['listed'] ? $dot['color'] : '#FFFDF7' }}" stroke="{{ $dot['listed'] ? '#FFFDF7' : '#8A8F8C' }}" stroke-width="2" />@endforeach
                </svg>
                </div>
            @else
                <div class="empty">No map outline is available for this place.</div>
            @endif
            <div class="legend">
                @if ($d['barangay'])
                    <span><span class="sw" style="background: #00685A; border-radius: 50%"></span>Listed</span>
                    <span><span class="sw" style="background: #D99A2B; border-radius: 50%"></span>Low on credits</span>
                    <span><span class="sw" style="background: #C64922; border-radius: 50%"></span>Near full</span>
                    <span><span class="sw" style="border: 1.5px solid #8A8F8C; border-radius: 50%"></span>Not listed</span>
                @else
                    <span>Fewer</span>@foreach (Chart::RAMP as $fill)<span class="sw" style="background: {{ $fill }}; margin: 0"></span>@endforeach<span>More bookings</span>
                @endif
            </div>
            <p class="sub small">{{ $d['place'] }}. Boundaries: PSGC, from OCHA COD-AB (NAMRIA, PSA).</p>
        </div>
        <div>
            @include('reports.sections.partials.area-table', ['rows' => $d['rows'], 'child' => $d['child'], 'compare' => $d['compare']])
            @if ($d['more'] > 0)<p class="sub small" style="margin-top: 2mm">{{ $d['more'] }} more {{ $page['format'] === 'both' ? 'on the next page' : 'not shown' }}.</p>@endif
        </div>
    </div>
@else
    @include('reports.sections.partials.area-table', ['rows' => $d['rows'], 'child' => $d['child'], 'compare' => $d['compare']])
@endif
