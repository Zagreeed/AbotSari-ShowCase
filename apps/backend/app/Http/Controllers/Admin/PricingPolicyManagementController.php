<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminIndexRequest;
use App\Http\Requests\Admin\PreviewPricingPolicyRequest;
use App\Http\Requests\Admin\SavePricingPolicyRequest;
use App\Http\Resources\AdminPricingPolicyResource;
use App\Http\Resources\PricingPolicyPreviewResource;
use App\Models\PricingPolicy;
use App\Services\Admin\PricingPolicyManagementService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PricingPolicyManagementController extends Controller
{
    public function show(): AdminPricingPolicyResource
    {
        return new AdminPricingPolicyResource(PricingPolicy::current()->load('actor'));
    }

    public function versions(AdminIndexRequest $request): AnonymousResourceCollection
    {
        return AdminPricingPolicyResource::collection(PricingPolicy::query()->with('actor')->orderByDesc('version')->paginate($request->integer('per_page', 15)));
    }

    public function preview(PreviewPricingPolicyRequest $request, PricingPolicyManagementService $service): PricingPolicyPreviewResource
    {
        return new PricingPolicyPreviewResource($service->preview($request->candidate()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying a pricing policy save.', required: true, type: 'string', infer: false)]
    public function store(SavePricingPolicyRequest $request, PricingPolicyManagementService $service): JsonResponse
    {
        $policy = $service->save($request->user(), $request->candidate(), $request->string('reason')->toString(), $request->idempotencyKey());

        return (new AdminPricingPolicyResource($policy))->response()->setStatusCode(201);
    }
}
