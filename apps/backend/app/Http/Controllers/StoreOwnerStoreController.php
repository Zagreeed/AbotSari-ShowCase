<?php

namespace App\Http\Controllers;

use App\Actions\Store\CompleteStoreSetup;
use App\Actions\Store\UpdateStoreProfile;
use App\Actions\Store\UpdateStoreSettings;
use App\Actions\StoreApplication\UploadStoreDocument;
use App\Enums\DocumentType;
use App\Http\Requests\StoreOwner\UpdateStorePhotoRequest;
use App\Http\Requests\StoreOwner\UpdateStoreProfileRequest;
use App\Http\Requests\StoreOwner\UpdateStoreSettingsRequest;
use App\Http\Requests\StoreOwner\ViewStoreOwnerRequest;
use App\Http\Resources\StoreOwnerStoreResource;
use App\Http\Resources\StoreSettingsResource;
use App\Services\Files\PrivateFileResponse;
use App\Services\OwnedStoreService;
use App\Services\StoreCreditBalanceService;
use App\Services\StoreDiscoveryService;
use App\Services\StoreEligibilityService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StoreOwnerStoreController extends Controller
{
    public function __construct(private readonly OwnedStoreService $stores) {}

    public function show(ViewStoreOwnerRequest $request): StoreOwnerStoreResource
    {
        return new StoreOwnerStoreResource($this->stores->approved($request->user()));
    }

    public function update(UpdateStoreProfileRequest $request, UpdateStoreProfile $action): StoreOwnerStoreResource
    {
        return new StoreOwnerStoreResource($action->handle($request->user(), $this->stores->approved($request->user()), $request->validated()));
    }

    /** Replaces the storefront photo. An approved store's photo shows to shoppers at once. */
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this request.', required: true, type: 'string', infer: false)]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function updatePhoto(UpdateStorePhotoRequest $request, UploadStoreDocument $action): StoreOwnerStoreResource
    {
        $store = $this->stores->approved($request->user());
        Gate::authorize('manage', $store);
        $action->handle($store, $request->user(), DocumentType::StorePhoto, $request->file('photo'), null, $request->idempotencyKey(), live: true);

        return new StoreOwnerStoreResource($store->fresh());
    }

    /** The owner's current storefront photo, whether or not the store is listed yet. */
    #[ApiResponse(200, 'Storefront photo stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(404, 'The store has no storefront photo yet.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function photo(ViewStoreOwnerRequest $request, StoreDiscoveryService $discovery, PrivateFileResponse $files): StreamedResponse
    {
        $store = $this->stores->approved($request->user());
        $file = $discovery->approvedPhotos($store->documents())->with('file')->latest('id')->first()?->file;
        abort_unless($file, 404);

        return $files->inline($file);
    }

    public function settings(ViewStoreOwnerRequest $request): StoreSettingsResource
    {
        return new StoreSettingsResource($this->stores->approved($request->user(), ['settings', 'operatingHours', 'paymentMethods']));
    }

    public function updateSettings(UpdateStoreSettingsRequest $request, UpdateStoreSettings $action): StoreSettingsResource
    {
        $store = $action->handle($request->user(), $this->stores->approved($request->user()), $request->validated());

        return new StoreSettingsResource($store);
    }

    /** Opens the store to shoppers once setup is done; repeating it changes nothing. */
    public function open(ViewStoreOwnerRequest $request, CompleteStoreSetup $action): StoreSettingsResource
    {
        return new StoreSettingsResource($action->handle($request->user(), $this->stores->approved($request->user())));
    }

    #[Response(type: 'array{data: array{store_id: int, max_parcel_capacity: int, held_parcels: int, reserved_parcels: int, is_bookable: bool, unavailable_reasons: list<string>, credit_balance: int, reserved_credits: int, available_credits: int}}')]
    public function availability(ViewStoreOwnerRequest $request, StoreEligibilityService $eligibility, StoreCreditBalanceService $credits): JsonResponse
    {
        $store = $this->stores->approved($request->user(), ['owner.user', 'settings', 'paymentMethods']);
        $result = $eligibility->evaluate($store);

        return response()->json(['data' => array_merge([
            'store_id' => (int) $store->id,
            'max_parcel_capacity' => (int) $store->settings->max_parcel_capacity,
            'held_parcels' => (int) $store->settings->current_parcel_count,
            'reserved_parcels' => (int) $store->settings->reserved_parcel_count,
            'is_bookable' => $result->isBookable,
            'unavailable_reasons' => $result->reasons,
        ], $credits->for($store))]);
    }
}
