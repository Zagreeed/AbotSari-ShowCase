<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminIndexRequest;
use App\Http\Requests\Admin\AdminMutationRequest;
use App\Http\Requests\Admin\CreateCreditPlanRequest;
use App\Http\Requests\Admin\UpdateCreditPlanRequest;
use App\Http\Resources\CreditPlanResource;
use App\Models\CreditPlan;
use App\Services\Admin\CreditPlanManagementService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CreditPlanManagementController extends Controller
{
    public function index(AdminIndexRequest $request): AnonymousResourceCollection
    {
        return CreditPlanResource::collection(CreditPlan::query()->withTrashed()->orderBy('code')->paginate($request->integer('per_page', 15)));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying credit plan creation.', required: true, type: 'string', infer: false)]
    public function store(CreateCreditPlanRequest $request, CreditPlanManagementService $service): JsonResponse
    {
        $plan = $service->create($request->user(), $request->safe()->except('Idempotency-Key'), $request->idempotencyKey());

        return (new CreditPlanResource($plan))->response()->setStatusCode(201);
    }

    public function update(UpdateCreditPlanRequest $request, CreditPlan $plan, CreditPlanManagementService $service): CreditPlanResource
    {
        return new CreditPlanResource($service->update($request->user(), $plan, $request->validated()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function activate(AdminMutationRequest $request, CreditPlan $plan, CreditPlanManagementService $service): CreditPlanResource
    {
        return new CreditPlanResource($service->setActive($request->user(), $plan, true, $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function deactivate(AdminMutationRequest $request, CreditPlan $plan, CreditPlanManagementService $service): CreditPlanResource
    {
        return new CreditPlanResource($service->setActive($request->user(), $plan, false, $request->idempotencyKey()));
    }
}
