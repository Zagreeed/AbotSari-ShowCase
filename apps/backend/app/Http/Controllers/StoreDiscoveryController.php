<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreDiscoveryRequest;
use App\Http\Resources\PublicRatingResource;
use App\Http\Resources\PublicStoreResource;
use App\Http\Resources\StoreAvailabilityResource;
use App\Services\Files\PrivateFileResponse;
use App\Services\StoreDiscoveryService;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StoreDiscoveryController extends Controller
{
    public function __construct(private StoreDiscoveryService $discovery, private PrivateFileResponse $files) {}

    public function index(StoreDiscoveryRequest $request): AnonymousResourceCollection
    {
        return PublicStoreResource::collection(
            $this->discovery->search($request->validated(), $request->url(), $request->query()),
        );
    }

    public function show(StoreDiscoveryRequest $request, int $store): PublicStoreResource
    {
        $model = $this->discovery->findVisible($store);
        $this->discovery->contextualize(collect([$model]), $request->validated());

        return new PublicStoreResource($model);
    }

    public function availability(StoreDiscoveryRequest $request, int $store): StoreAvailabilityResource
    {
        $model = $this->discovery->findVisible($store);
        $this->discovery->contextualize(collect([$model]), $request->validated());

        return new StoreAvailabilityResource($model);
    }

    public function ratings(StoreDiscoveryRequest $request, int $store): AnonymousResourceCollection
    {
        $model = $this->discovery->findVisible($store);

        return PublicRatingResource::collection(
            $model->ratings()->where('is_visible', true)->latest('id')->paginate($request->integer('per_page', 15))->withQueryString(),
        );
    }

    /** The listed store's latest approved storefront photo. */
    #[ApiResponse(200, 'Approved storefront photo stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(404, 'Store not listed, or it has no approved storefront photo.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function photo(StoreDiscoveryRequest $request, int $store): StreamedResponse
    {
        $model = $this->discovery->findVisible($store);
        $file = $this->discovery->approvedPhotos($model->documents())->with('file')->latest('id')->first()?->file;
        abort_unless($file, 404);

        return $this->files->inline($file);
    }
}
