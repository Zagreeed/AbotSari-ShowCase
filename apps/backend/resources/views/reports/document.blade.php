<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $title }}</title>
<style>
@font-face { font-family: 'Jakarta'; src: url(data:font/woff2;base64,{{ $font }}) format('woff2'); font-weight: 200 800; }
@page { size: A4 portrait; margin: 0 }
@page landscape { size: A4 landscape; margin: 0 }
:root { --paper: #FFFDF7; --ink: #1F2523; --sub: #5B6461; --rule: #CFC6B8; --soft: #E5DED2; --own: #C64922; --teal: #00685A; --amber: #8D6414; --bad: #B3261E; --wash: #E4F0EC; --tint: #FBEDE5; }
* { box-sizing: border-box; margin: 0; padding: 0 }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { font: 400 10pt/1.4 'Jakarta', system-ui, sans-serif; color: var(--ink); background: #D9D3C8; font-variant-numeric: tabular-nums }
.sheet { width: 210mm; height: 296.5mm; padding: 14mm 15mm 11mm; background: var(--paper); position: relative; display: flex; flex-direction: column; gap: 4mm; break-after: page; break-inside: avoid; margin: 0 auto 8mm; box-shadow: 0 4px 14px rgba(13,31,26,.18) }
.sheet.l { page: landscape; width: 297mm; height: 209.5mm; padding: 12mm 15mm 10mm }
.sheet:last-of-type { break-after: auto }
.sheet::before, .sheet::after { content: ""; position: absolute; top: 0; height: 2.2mm }
.sheet::before { left: 0; width: 50%; background: var(--own) }
.sheet::after { right: 0; width: 34%; background: var(--teal) }
@media print { body { background: none } .sheet { margin: 0; box-shadow: none } }
.pm { display: flex; justify-content: space-between; align-items: flex-end; gap: 6mm; border-bottom: 1.5px dashed var(--rule); padding-bottom: 2mm; color: var(--sub); font-size: 8.5pt; font-weight: 700 }
.pm b { color: var(--ink) }
.pf { margin-top: auto; display: flex; justify-content: space-between; gap: 6mm; border-top: 1px solid var(--rule); padding-top: 2mm; color: var(--sub); font-size: 8pt; font-weight: 600 }
.pf .conf { color: var(--bad); font-weight: 800; letter-spacing: .08em; text-transform: uppercase }
h1 { font-weight: 800; font-size: 26pt; line-height: 1.12; letter-spacing: -.02em }
h2 { font-weight: 800; font-size: 16pt; line-height: 1.2; letter-spacing: -.01em }
h2 small { font-size: 9pt; font-weight: 700; color: var(--sub); letter-spacing: 0; margin-left: 2mm }
h3 { font-weight: 800; font-size: 10.5pt; border-top: 1.5px dashed var(--rule); padding-top: 2mm }
.sub { color: var(--sub) }
.small { font-size: 8.5pt }
.lead { font-size: 10.5pt; color: var(--sub); max-width: 170mm }
.grid { display: grid; gap: 4mm }
.g2 { grid-template-columns: 1fr 1fr } .g3 { grid-template-columns: repeat(3, 1fr) } .g4 { grid-template-columns: repeat(4, 1fr) }
.split { display: grid; grid-template-columns: 1.25fr 1fr; gap: 6mm; align-items: start }
.tile { border: 1px solid var(--soft); border-radius: 2mm; padding: 3mm 3.5mm; display: grid; gap: .6mm; align-content: start; background: #fff }
.tile .v { font-weight: 800; font-size: 17pt; line-height: 1.1; letter-spacing: -.02em }
.tile .k { font-size: 8.5pt; font-weight: 700; color: var(--sub) }
.chg { font-size: 8pt; font-weight: 800; border-radius: 1mm; padding: .2mm 1.4mm; justify-self: start; white-space: nowrap }
table.fixed { table-layout: fixed }
table.fixed td { white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.chg.up { background: var(--wash); color: var(--teal) } .chg.down { background: var(--tint); color: var(--own) } .chg.flat, .chg.new { background: #EFE9E0; color: var(--sub) }
.tot { display: flex; align-items: baseline; gap: 2mm; border-top: 2px solid var(--ink); border-bottom: 2px solid var(--ink); padding: 1.6mm 0; font-weight: 700 }
.tot .d { flex: 1; border-bottom: 1.5px dotted #A79C8C; transform: translateY(-1mm) }
.tot b { font-weight: 800; font-size: 11pt }
table { width: 100%; border-collapse: collapse; font-size: 8.8pt }
th { text-align: left; color: var(--sub); font-weight: 700; font-size: 8pt; padding: 1.4mm 1.5mm; border-bottom: 1.5px solid var(--ink) }
td { padding: 1.35mm 1.5mm; border-bottom: 1px dotted var(--rule); vertical-align: middle }
td.n, th.n { text-align: right }
tr.total td { font-weight: 800; border-top: 1.5px solid var(--ink); border-bottom: 0 }
.sw { display: inline-block; width: 2.6mm; height: 2.6mm; border-radius: .6mm; margin-right: 1.4mm; vertical-align: -.3mm }
.legend { display: flex; flex-wrap: wrap; gap: 2mm 5mm; font-size: 8.5pt; font-weight: 600; color: var(--sub) }
.note { border-left: 1.2mm solid var(--own); background: var(--tint); padding: 2.4mm 3.5mm; border-radius: 0 1.5mm 1.5mm 0; display: grid; gap: 1mm; font-size: 9.2pt }
.note b { font-size: 10pt }
.fnd { border-radius: 2mm; background: var(--wash); padding: 3mm 3.5mm; display: grid; gap: 1.2mm }
.fnd.alt { background: var(--tint) }
.pill { display: inline-block; font-size: 7.5pt; font-weight: 800; border-radius: 1mm; padding: .2mm 1.3mm; margin-right: 1mm; background: #EFE9E0; color: var(--sub) }
.pill.bad { background: var(--tint); color: var(--own) } .pill.ok { background: var(--wash); color: var(--teal) }
.bar { height: 2.4mm; background: #EFE9E0; border-radius: 1mm; overflow: hidden }
.bar i { display: block; height: 100% }
.empty { border: 1.5px dashed var(--rule); border-radius: 2mm; padding: 10mm; text-align: center; color: var(--sub) }
svg { display: block; width: 100%; height: auto; overflow: visible }
svg text { font-family: 'Jakarta', system-ui, sans-serif }
.cover { justify-content: flex-start }
.cover .mark { width: 22mm; margin-top: 30mm }
.cover .rule { border-bottom: 1.5px dashed var(--rule); padding-bottom: 6mm; display: grid; gap: 3mm }
.cover dl { display: grid; grid-template-columns: 34mm 1fr; gap: 2mm 4mm; margin-top: auto; font-size: 10pt }
.cover dt { color: var(--sub); font-weight: 700 }
.cover dd { font-weight: 600 }
.stamp { position: absolute; right: 18mm; top: 34mm; border: 2.5px solid var(--bad); color: var(--bad); font-weight: 800; letter-spacing: .12em; padding: 2mm 4mm; border-radius: 2mm; transform: rotate(-8deg); font-size: 12pt }
.toc a { display: flex; gap: 2mm; align-items: baseline; padding: 2mm 0; color: var(--ink); text-decoration: none; font-weight: 600 }
.toc a .d { flex: 1; border-bottom: 1.5px dotted #A79C8C }
.cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: .9mm }
.cal span { aspect-ratio: 1.35; border-radius: .8mm; display: grid; place-items: center; font-size: 8pt; font-weight: 700; position: relative }
.cal span small { position: absolute; left: 1mm; top: .6mm; font-size: 6pt; font-weight: 600; opacity: .7 }
.cal .h { aspect-ratio: auto; font-size: 7pt; color: var(--sub); font-weight: 800 }
.heat { display: grid; grid-template-columns: 12mm repeat(24, 1fr) 14mm; gap: .7mm; font-size: 7pt; font-weight: 700; align-items: center }
.heat span { height: 7.5mm; border-radius: .7mm; display: grid; place-items: center }
.heat .lab { height: auto; justify-items: start; color: var(--sub) }
.funnel { display: grid; gap: 2.5mm }
.funnel .row { display: grid; grid-template-columns: 44mm 1fr 30mm; gap: 3mm; align-items: center; font-weight: 700 }
.funnel .track { height: 9mm; background: #EFE9E0; border-radius: 1.2mm; overflow: hidden }
.funnel .track i { display: flex; align-items: center; height: 100%; color: #fff; font-size: 8.5pt; padding-left: 2mm; font-style: normal }
.card4 { border: 1px solid var(--soft); border-top: 1.5mm solid var(--c); border-radius: 2mm; padding: 3mm 4mm; display: grid; gap: 1.6mm; background: #fff; align-content: start }
.card4 .v { font-weight: 800; font-size: 18pt; letter-spacing: -.02em }
.kv { display: flex; justify-content: space-between; gap: 2mm; font-size: 9pt; border-bottom: 1px dotted var(--rule); padding: .6mm 0 }
.kv b { font-weight: 800 }
</style>
</head>
<body>
@foreach ($pages as $page)
@php($d = $page['data'])
<section class="sheet {{ $page['orientation'] === 'landscape' ? 'l' : 'p' }} {{ $page['section'] === 'cover' ? 'cover' : '' }}" id="page-{{ $page['n'] }}" data-page="{{ $page['n'] }}">
    @if ($page['section'] !== 'cover')
        <div class="pm"><b>{{ $title }}</b><span>{{ $period }}</span></div>
        <h2>{{ $page['title'] }}@if ($page['continued'])<small>continued</small>@endif</h2>
    @endif
    @if ($page['note'])
        <div class="note">
            @if ($page['note']['headline'])<b>{{ $page['note']['headline'] }}</b>@endif
            @if ($page['note']['why'])<div><b>Why it matters:</b> {{ $page['note']['why'] }}</div>@endif
            @if ($page['note']['recommendation'])<div><b>Recommendation:</b> {{ $page['note']['recommendation'] }}</div>@endif
        </div>
    @endif
    @include('reports.sections.'.$page['section'], ['d' => $d, 'page' => $page, 'logo' => $logo])
    <div class="pf"><span>AbotSari head office</span>@if ($confidential)<span class="conf">Confidential</span>@endif<span>{{ $page['n'] }} of {{ $total }}</span></div>
</section>
@endforeach
</body>
</html>
