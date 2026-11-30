@if ($d['confidential'] ?? false)<span class="stamp">CONFIDENTIAL</span>@endif
<img class="mark" src="data:image/png;base64,{{ $logo }}" alt="">
<div class="rule">
    <span class="sub" style="font-weight: 800; letter-spacing: .08em; text-transform: uppercase; font-size: 9pt">AbotSari network report</span>
    <h1>{{ $d['title'] }}</h1>
    <p class="lead">{{ $d['period'] }}. {{ $d['place'] }}.@if ($d['compare']) {{ $d['compare'] }}.@endif</p>
</div>
<dl>
    @if ($d['author'])<dt>Prepared by</dt><dd>{{ $d['author'] }}, AbotSari head office</dd>@endif
    <dt>Issued</dt><dd>{{ $d['issued'] }}</dd>
    <dt>Written for</dt><dd>{{ $d['audience'] }}</dd>
    @unless ($d['store_names'])<dt>Store names</dt><dd>Replaced by a number and their barangay.</dd>@endunless
</dl>
