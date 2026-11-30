<div class="toc">
    @foreach ($d['entries'] as $entry)
        <a href="#page-{{ $entry['page'] }}"><span>{{ $entry['title'] }}</span>@if ($entry['orientation'] === 'landscape')<span class="pill">wide page</span>@endif<span class="d"></span><b>{{ $entry['page'] }}</b></a>
    @endforeach
</div>
