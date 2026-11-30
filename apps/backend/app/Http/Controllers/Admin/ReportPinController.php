<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveReportPinRequest;
use App\Http\Resources\AdminReportPinResource;
use App\Models\AdminReportPin;
use App\Services\Admin\Reports\ReportService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Gate;

/** Views pinned from Analytics. Each administrator sees only their own. */
class ReportPinController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return AdminReportPinResource::collection(AdminReportPin::query()->where('user_id', request()->user()->id)->orderByDesc('id')->get());
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this pin.', required: true, type: 'string', infer: false)]
    public function store(SaveReportPinRequest $request, ReportService $reports): JsonResponse
    {
        $pin = $reports->pin($request->user(), $request->safe()->except('Idempotency-Key'), $request->idempotencyKey());

        return (new AdminReportPinResource($pin))->response()->setStatusCode(201);
    }

    public function destroy(AdminReportPin $pin): HttpResponse
    {
        Gate::authorize('delete', $pin);
        $pin->delete();

        return response()->noContent();
    }
}
