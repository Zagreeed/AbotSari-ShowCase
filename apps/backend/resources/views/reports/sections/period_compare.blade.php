<p class="sub">Against {{ $d['previous'] }}, the same number of days just before.</p>
<table>
    <tr><th>Figure</th><th class="n">This period</th><th class="n">Previous</th><th class="n">Change</th><th style="width: 30%">Per day: this period, then previous</th></tr>
    @foreach ($d['rows'] as $row)
        <tr>
            <td style="font-weight: 700">{{ $row['label'] }}</td>
            <td class="n" style="font-weight: 800">{{ $row['now'] }}</td>
            <td class="n">{{ $row['then'] }}</td>
            <td class="n"><span class="chg {{ $row['change']['tone'] }}">{{ $row['change']['text'] }}</span></td>
            <td>
                @if ($row['spark'])
                    @php($top = max([1, ...$row['spark'], ...$row['before']]))
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 3mm">
                        <x-report.spark :values="$row['spark']" color="#00685A" :height="24" :max="$top" />
                        <x-report.spark :values="$row['before']" color="#8A8F8C" :height="24" :max="$top" :dashed="true" />
                    </div>
                @endif
            </td>
        </tr>
    @endforeach
</table>
