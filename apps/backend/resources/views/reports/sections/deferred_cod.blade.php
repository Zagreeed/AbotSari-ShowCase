<p class="lead">Deferred COD lets a shopper pay a parcel's COD later: the store pays the courier, and the shopper repays the store. This is what shoppers still owe, as of today.</p>
<x-report.hbars :rows="$d['buckets']" :money="true" />
<div class="tot"><span>Shoppers late on a repayment</span><span class="d"></span><b>{{ $d['late'] }}</b></div>
<h3>COD paid to couriers in the period</h3>
<div class="grid g2">
    <div class="tile"><span class="k">COD paid</span><span class="v">{{ $d['cod']['total'] }}</span></div>
    <div class="tile"><span class="k">Parcels</span><span class="v">{{ $d['cod']['parcels'] }}</span></div>
</div>
<x-report.columns :labels="$d['cod']['labels']" :series="[['label' => 'COD paid', 'color' => '#C64922', 'values' => $d['cod']['values']]]" :width="760" :height="250" :money="true" :fit="10" />
