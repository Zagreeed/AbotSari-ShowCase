<?php

namespace App\Http\Controllers\Admin;

use App\Enums\StoreApplicationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminReasonRequest;
use App\Http\Requests\Admin\ApproveStoreApplicationRequest;
use App\Http\Requests\Admin\RequestStoreApplicationChangesRequest;
use App\Http\Requests\Admin\StoreApplicationIndexRequest;
use App\Http\Resources\AdminStoreApplicationResource;
use App\Models\Store;
use App\Models\StoreDocument;
use App\Services\Admin\StoreApplicationExport;
use App\Services\Admin\StoreApplicationReviewService;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StoreApplicationReviewController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    public function index(StoreApplicationIndexRequest $request): AnonymousResourceCollection
    {
        $query = $this->filtered($request)->with(['owner.user', 'reviewer.user', 'documents' => fn ($query) => $query->with('file')->orderBy('id')]);

        return AdminStoreApplicationResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    /**
     * The cities applications come from, for the area filter. Drafts aren't applications yet.
     *
     * @response array{data: list<string>}
     */
    public function cities(): JsonResponse
    {
        return response()->json(['data' => Store::query()
            ->where('application_status', '!=', StoreApplicationStatus::Draft)
            ->whereNotNull('city')->distinct()->orderBy('city')->pluck('city')->values()]);
    }

    /** The same rows as the list (same status, city, search and sort), as a styled Excel download. */
    #[ApiResponse(200, 'Excel sheet of the filtered store applications.', mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', format: 'binary')]
    public function export(StoreApplicationIndexRequest $request, StoreApplicationExport $export): BinaryFileResponse
    {
        $statuses = array_map(fn (string $status) => StoreApplicationExport::label(StoreApplicationStatus::from($status)), $request->statuses());
        $title = 'AbotSari store applications: '.($statuses === [] ? 'All' : implode(', ', $statuses))
            .($request->filled('city') ? ', '.$request->validated('city') : '');
        $path = tempnam(sys_get_temp_dir(), 'apps');
        $export->write($this->filtered($request)->with(['owner.user', 'reviewer.user']), $title, $path);

        return response()->download($path, 'store-applications-'.now('Asia/Manila')->toDateString().'.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ])->deleteFileAfterSend();
    }

    /** @return Builder<Store> */
    private function filtered(StoreApplicationIndexRequest $request): Builder
    {
        // Drafts aren't applications until the owner submits them.
        $query = Store::query()->where('application_status', '!=', StoreApplicationStatus::Draft);
        match ($request->validated('sort')) {
            // Reviewable rows first when a tab mixes them with ones still with the owner.
            'oldest' => $query->orderByRaw('CASE WHEN application_status = ? THEN 0 ELSE 1 END', [StoreApplicationStatus::PendingReview->value])
                ->oldest('submitted_at')->oldest('id'),
            'reviewed' => $query->latest('reviewed_at')->latest('id'),
            default => $query->latest('submitted_at')->latest('id'),
        };
        if ($statuses = $request->statuses()) {
            $query->whereIn('application_status', $statuses);
        }
        if ($request->filled('round')) {
            $sentBack = fn ($history) => $history->where('status_type', 'application')
                ->where('to_status', StoreApplicationStatus::ChangesRequested->value);
            $request->validated('round') === 'sent_back'
                ? $query->whereHas('statusHistories', $sentBack)
                : $query->whereDoesntHave('statusHistories', $sentBack);
        }
        if ($request->filled('city')) {
            $query->where('city', $request->validated('city'));
        }
        if ($request->filled('search')) {
            $search = $request->validated('search');
            $query->where(fn ($builder) => $builder->where('name', 'like', "%{$search}%")->orWhere('city', 'like', "%{$search}%"));
        }

        return $query;
    }

    public function show(Store $application): AdminStoreApplicationResource
    {
        return new AdminStoreApplicationResource($this->loadDetail($application));
    }

    #[ApiResponse(200, 'Authorized private store-application document stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function document(Request $request, Store $application, StoreDocument $document): StreamedResponse
    {
        $request->validate([
            /** `thumb` answers a small JPEG preview instead of the original image. */
            'size' => ['sometimes', Rule::in(['thumb'])],
        ]);
        abort_unless($document->store_id === $application->id, 404);
        $document->load('file');
        abort_if($document->file === null, 404);

        return $request->query('size') === 'thumb'
            ? $this->files->thumbnail($document->file)
            : $this->files->inline($document->file);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this decision.', required: true, type: 'string', infer: false)]
    public function approve(ApproveStoreApplicationRequest $request, Store $application, StoreApplicationReviewService $service): AdminStoreApplicationResource
    {
        return new AdminStoreApplicationResource($this->loadDetail($service->approve($request->user()->administratorProfile, $application, $request->validated('document_ids'), $request->idempotencyKey())));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this decision.', required: true, type: 'string', infer: false)]
    public function reject(AdminReasonRequest $request, Store $application, StoreApplicationReviewService $service): AdminStoreApplicationResource
    {
        return new AdminStoreApplicationResource($this->loadDetail($service->reject($request->user()->administratorProfile, $application, $request->validated('reason'), $request->idempotencyKey())));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this decision.', required: true, type: 'string', infer: false)]
    public function requestChanges(RequestStoreApplicationChangesRequest $request, Store $application, StoreApplicationReviewService $service): AdminStoreApplicationResource
    {
        return new AdminStoreApplicationResource($this->loadDetail($service->requestChanges($request->user()->administratorProfile, $application, $request->validated('reason'), $request->validated('document_ids'), $request->idempotencyKey())));
    }

    /** Everything the review page shows for one application; decisions answer with the same shape. */
    private function loadDetail(Store $store): Store
    {
        return $store->load([
            'owner.user', 'reviewer.user', 'settings', 'operatingHours',
            'documents' => fn ($query) => $query->with('file')->orderBy('id'),
            'statusHistories' => fn ($query) => $query->with('actor')->orderBy('occurred_at')->orderBy('id'),
        ]);
    }
}
