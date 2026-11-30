<div class="grid g3" style="align-content: start">
    @foreach ($d['panels'] as $panel)
        <div class="card4" style="--c: {{ $panel['color'] }}">
            <span class="k" style="font-weight: 800">{{ $panel['title'] }}</span>
            <span class="v">{{ $panel['total'] }}</span>
            <x-report.columns :labels="$d['labels']" :series="[['label' => $panel['title'], 'color' => $panel['color'], 'values' => $panel['values']]]" :width="360" :height="260" :money="true" :fit="5" />
            <span class="sub small">{{ $panel['what'] }}. Each chart has its own scale.</span>
        </div>
    @endforeach
</div>
<p class="sub small">Credit sales are AbotSari's revenue, store fees are the stores' income, and COD passes through to couriers. They are never added together.</p>
