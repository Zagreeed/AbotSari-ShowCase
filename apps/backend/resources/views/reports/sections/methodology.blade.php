<div class="grid" style="gap: 2mm">
    @foreach ($d['general'] as $line)<p>{{ $line }}</p>@endforeach
</div>
@foreach ($d['methods'] as $title => $method)
    <h3>{{ $title }}</h3>
    <p>{{ $method }}</p>
@endforeach
