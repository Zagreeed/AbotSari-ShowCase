<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveReportScheduleRequest;
use App\Http\Resources\AdminReportScheduleResource;
use App\Models\AdminReportSchedule;
use App\Models\User;
use App\Services\Admin\Reports\ReportService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response as HttpResponse;

/** Schedules repeat a report for head office; any administrator can see and change them. */
class ReportScheduleController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return AdminReportScheduleResource::collection(AdminReportSchedule::query()->orderByDesc('active')->orderBy('next_run_at')->get());
    }

    /** Active administrators a schedule can mail: names only. */
    #[Response(type: 'array{data: list<array{id: int, name: string}>}')]
    public function recipients(): JsonResponse
    {
        return response()->json(['data' => User::query()->where('role', UserRole::Administrator->value)->where('is_active', true)->orderBy('first_name')->orderBy('last_name')
            ->get()->map(fn (User $user): array => ['id' => (int) $user->id, 'name' => $user->name])->values()]);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying schedule creation.', required: true, type: 'string', infer: false)]
    public function store(SaveReportScheduleRequest $request, ReportService $reports): JsonResponse
    {
        $schedule = $reports->createSchedule($request->user(), $request->safe()->except('Idempotency-Key'), $request->idempotencyKey());

        return (new AdminReportScheduleResource($schedule))->response()->setStatusCode(201);
    }

    public function update(SaveReportScheduleRequest $request, AdminReportSchedule $schedule, ReportService $reports): AdminReportScheduleResource
    {
        return new AdminReportScheduleResource($reports->updateSchedule($request->user(), $schedule, $request->safe()->except('Idempotency-Key')));
    }

    public function destroy(AdminReportSchedule $schedule, ReportService $reports): HttpResponse
    {
        $reports->deleteSchedule(request()->user(), $schedule);

        return response()->noContent();
    }
}
