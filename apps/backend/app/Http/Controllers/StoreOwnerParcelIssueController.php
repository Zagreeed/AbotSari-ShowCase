<?php

namespace App\Http\Controllers;

use App\Actions\Parcel\ReportParcelIssue;
use App\Enums\ParcelIssueType;
use App\Http\Requests\Parcel\ReportParcelIssueRequest;
use App\Http\Resources\ParcelIssueResource;
use App\Services\OwnedStoreService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class StoreOwnerParcelIssueController extends Controller
{
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[Response(
        status: 409,
        description: 'The parcel is no longer arriving.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Only an arriving parcel can have a delivery issue reported.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]]],
    )]
    #[Response(429, 'Private-file upload rate limit exceeded.')]
    #[Response(503, 'Private-file service temporarily unavailable.')]
    public function __invoke(ReportParcelIssueRequest $request, int $booking, int $parcel, OwnedStoreService $stores, ReportParcelIssue $action): JsonResponse
    {
        [$model, $parcelModel] = $stores->bookingParcel($request->user(), $booking, $parcel, ['store']);
        Gate::authorize('reportIssue', $parcelModel);

        return (new ParcelIssueResource($action->handle(
            $request->user()->storeOwnerProfile, $model, $parcelModel, ParcelIssueType::from($request->validated('type')),
            $request->validated('presented_reference'), $request->validated('details'), $request->file('evidence'), $request->idempotencyKey(),
        )))->response()->setStatusCode(201);
    }
}
