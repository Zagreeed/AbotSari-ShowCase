<?php

namespace App\Http\Controllers;

use App\Actions\StoreApplication\CreateStoreApplication;
use App\Actions\StoreApplication\DeleteStoreDocument;
use App\Actions\StoreApplication\SubmitStoreApplication;
use App\Actions\StoreApplication\UpdateStoreApplication;
use App\Actions\StoreApplication\UploadStoreDocument;
use App\Actions\StoreApplication\WithdrawStoreApplication;
use App\Enums\DocumentType;
use App\Http\Requests\StoreApplication\ApplicationMutationRequest;
use App\Http\Requests\StoreApplication\CreateStoreApplicationRequest;
use App\Http\Requests\StoreApplication\DeleteStoreDocumentRequest;
use App\Http\Requests\StoreApplication\StoreDocumentRequest;
use App\Http\Requests\StoreApplication\UpdateStoreApplicationRequest;
use App\Http\Requests\StoreApplication\ViewStoreApplicationRequest;
use App\Http\Resources\StoreApplicationResource;
use App\Models\Store;
use App\Models\StoreDocument;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;

class StoreApplicationController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying application creation.', required: true, type: 'string', infer: false)]
    public function store(CreateStoreApplicationRequest $request, CreateStoreApplication $action): JsonResponse
    {
        $store = $action->handle($request->user()->storeOwnerProfile, $this->fields($request->validated()), $request->idempotencyKey());

        return (new StoreApplicationResource($store))->response()->setStatusCode(201);
    }

    public function show(ViewStoreApplicationRequest $request): StoreApplicationResource
    {
        return new StoreApplicationResource($this->current($request->user()->storeOwnerProfile->id));
    }

    public function update(UpdateStoreApplicationRequest $request, UpdateStoreApplication $action): StoreApplicationResource
    {
        $store = $action->handle($request->storeApplication(), $request->user(), $this->fields($request->validated()));

        return new StoreApplicationResource($store);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this upload.', required: true, type: 'string', infer: false)]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function upload(StoreDocumentRequest $request, UploadStoreDocument $action): StoreApplicationResource
    {
        $data = $request->validated();
        $store = $request->user()->storeOwnerProfile->currentStore;

        return new StoreApplicationResource($action->handle(
            $store,
            $request->user(),
            DocumentType::from($data['document_type']),
            $request->file('document'),
            $data['expires_on'] ?? null,
            $request->idempotencyKey(),
        ));
    }

    public function destroyDocument(DeleteStoreDocumentRequest $request, int $document, DeleteStoreDocument $action): JsonResponse
    {
        $action->handle(StoreDocument::query()->findOrFail($document), $request->user());

        return response()->json(null, 204);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function submit(ApplicationMutationRequest $request, SubmitStoreApplication $action): StoreApplicationResource
    {
        return new StoreApplicationResource($action->handle($request->user()->storeOwnerProfile->currentStore, $request->user(), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function withdraw(ApplicationMutationRequest $request, WithdrawStoreApplication $action): StoreApplicationResource
    {
        return new StoreApplicationResource($action->handle($request->user()->storeOwnerProfile->currentStore, $request->user(), $request->idempotencyKey()));
    }

    private function current(int $ownerId): Store
    {
        return Store::query()->where('store_owner_profile_id', $ownerId)->with(['documents.file', 'statusHistories'])->latest('id')->firstOrFail();
    }

    private function fields(array $data): array
    {
        return array_intersect_key($data, array_flip(['name', 'address', 'barangay', 'city', 'latitude', 'longitude', 'description']));
    }
}
