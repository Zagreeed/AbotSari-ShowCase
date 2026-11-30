@if ($d['rows'] === [])
    <div class="empty">No administrator made a change in this period.</div>
@else
    <table class="fixed">
        <tr><th style="width: 14%">When</th><th style="width: 17%">Administrator</th><th style="width: 30%">Action</th><th>On</th><th style="width: 10%">Outcome</th></tr>
        @foreach ($d['rows'] as $row)
            <tr><td class="sub">{{ $row[0] }}</td><td style="font-weight: 700">{{ $row[1] }}</td><td>{{ $row[2] }}</td><td>{{ $row[3] }}</td><td><span class="pill {{ $row[4] === 'Done' ? 'ok' : 'bad' }}">{{ $row[4] }}</span></td></tr>
        @endforeach
    </table>
    @if ($d['more'])<p class="sub small">The extract stops at {{ number_format($d['count']) }} actions. The full log is in the console's Audit log.</p>@endif
@endif
