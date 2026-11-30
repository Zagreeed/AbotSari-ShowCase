<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ParcelIssueType;
use App\Http\Controllers\Controller;
use App\Http\Resources\ParcelIssueResource;
use App\Models\ParcelIssue;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Delivery issues Store Owners reported, for administrator review. */
class ParcelIssueController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'store_id' => ['sometimes', 'integer'],
            'type' => ['sometimes', Rule::enum(ParcelIssueType::class)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $query = ParcelIssue::query()->latest()->orderByDesc('id');
        $query->when($filters['store_id'] ?? null, fn ($issues, $store) => $issues->where('store_id', $store));
        $query->when($filters['type'] ?? null, fn ($issues, $type) => $issues->where('type', $type));

        return ParcelIssueResource::collection($query->paginate($filters['per_page'] ?? 15)->withQueryString());
    }

    #[ApiResponse(200, 'Authorized private parcel-issue evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function evidence(int $issue): StreamedResponse
    {
        $file = ParcelIssue::query()->with('evidenceFile')->findOrFail($issue)->evidenceFile;
        abort_unless($file, 404);

        return $this->files->inline($file);
    }
}
