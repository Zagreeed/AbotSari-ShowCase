<?php

namespace App\Http\Controllers;

use App\Models\StoreDocument;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrivateStoreDocumentController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[ApiResponse(200, 'Authorized private store-application document stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(404, 'Store-application document not found.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(Request $request, int $document): StreamedResponse
    {
        $ownerId = $request->user()->storeOwnerProfile?->id;
        abort_unless($ownerId, 403);
        $model = StoreDocument::query()->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId))->with('file')->findOrFail($document);
        $file = $model->file;

        return $this->files->inline($file);
    }
}
