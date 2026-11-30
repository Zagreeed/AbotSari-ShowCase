<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ReportStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminMutationRequest;
use App\Http\Requests\Admin\CreateReportRequest;
use App\Http\Requests\Admin\ReportIndexRequest;
use App\Http\Requests\Admin\UpdateReportRequest;
use App\Http\Resources\AdminReportResource;
use App\Models\AdminReport;
use App\Services\Admin\AdminActivityRecorder;
use App\Services\Admin\Reports\ReportCatalogue;
use App\Services\Admin\Reports\ReportDocument;
use App\Services\Admin\Reports\ReportService;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Reports: drafts an administrator builds in four steps, then PDFs made on the server in the
 * background. The preview is the same HTML the PDF prints, page for page.
 */
class ReportController extends Controller
{
    /** Every section a report can carry (with its page orientation and who may read it) and the templates. */
    #[Response(type: 'array{data: array{sections: list<array{key: string, title: string, summary: string, icon: string, orientation: string, formats: list<string>, audiences: list<string>, method: string|null, pinnable: bool}>, templates: list<array{key: string, name: string, for: string, icon: string, tone: string, audience: string, sections: list<string>, landscape_pages: int}>}}')]
    public function catalogue(): JsonResponse
    {
        return response()->json(['data' => ReportCatalogue::toArray()]);
    }

    public function index(ReportIndexRequest $request): AnonymousResourceCollection
    {
        $query = $request->validated('status', 'made') === 'draft'
            ? AdminReport::query()->where('status', ReportStatus::Draft->value)->where('created_by_user_id', $request->user()->id)->orderByDesc('updated_at')
            : AdminReport::query()->where('status', '!=', ReportStatus::Draft->value)->orderByDesc('created_at');

        return AdminReportResource::collection($query->with(['author', 'file'])->orderByDesc('id')->paginate($request->integer('per_page', 10)));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying report creation.', required: true, type: 'string', infer: false)]
    public function store(CreateReportRequest $request, ReportService $reports): JsonResponse
    {
        $report = $reports->create($request->user(), $request->safe()->except('Idempotency-Key'), $request->idempotencyKey());

        return (new AdminReportResource($report->load(['author', 'file'])))->response()->setStatusCode(201);
    }

    public function show(AdminReport $report): AdminReportResource
    {
        Gate::authorize('view', $report);

        return new AdminReportResource($report->load(['author', 'file']));
    }

    /** Saves the draft: any of title, step and the whole settings. */
    public function update(UpdateReportRequest $request, AdminReport $report, ReportService $reports): AdminReportResource
    {
        Gate::authorize('update', $report);

        return new AdminReportResource($reports->update($report, $request->validated())->load(['author', 'file']));
    }

    public function destroy(AdminReport $report, ReportService $reports): HttpResponse
    {
        Gate::authorize('delete', $report);
        $reports->delete(request()->user(), $report);

        return response()->noContent();
    }

    /**
     * The draft's pages as they will print: one HTML document of fixed A4 sheets (portrait or
     * landscape), and the page list. Show it in a sandboxed frame; it runs no scripts.
     */
    #[Response(type: 'array{data: array{html: string, pages: list<array{n: int, section: string, title: string, orientation: string}>, period: array{from: string, to: string}}}')]
    public function preview(AdminReport $report, ReportDocument $document): JsonResponse
    {
        Gate::authorize('update', $report);
        $built = $document->build($report);

        return response()->json(['data' => ['html' => $built['html'], 'pages' => $built['pages'], 'period' => ['from' => $built['from'], 'to' => $built['to']]]]);
    }

    /** Starts making the PDF in the background; poll the report for `progress`. Also retries a failed one. */
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this request.', required: true, type: 'string', infer: false)]
    public function generate(AdminMutationRequest $request, AdminReport $report, ReportService $reports): AdminReportResource
    {
        Gate::authorize('generate', $report);

        return new AdminReportResource($reports->generate($request->user(), $report, $request->idempotencyKey())->load(['author', 'file']));
    }

    /** The built PDF. Every download is written to the audit log. */
    public function pdf(AdminReport $report, PrivateFileResponse $files, AdminActivityRecorder $activity): StreamedResponse
    {
        Gate::authorize('download', $report);
        $activity->audit(request()->user(), $report, 'report.downloaded');

        return $files->inline($report->file()->firstOrFail());
    }
}
