<?php

namespace App\Http\Controllers;

use App\Actions\Claim\CompleteClaimVerification;
use App\Actions\Claim\VerifyClaimCredential;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Requests\Booking\VerifyClaimRequest;
use App\Http\Resources\ClaimVerificationResource;
use App\Models\ClaimVerification;
use App\Models\StoreOwnerProfile;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class StoreOwnerClaimVerificationController extends Controller
{
    #[Response(429, 'More than 30 pickup-QR scans in a minute.')]
    public function store(VerifyClaimRequest $request, VerifyClaimCredential $action): JsonResponse|ClaimVerificationResource
    {
        $owner = StoreOwnerProfile::query()->where('user_id', $request->user()->id)->firstOrFail();
        $verification = $action->handle($owner, $request->validated('qr_payload'));
        if (! $verification) {
            return response()->json(['data' => ['result' => 'invalid']], 200);
        }

        return (new ClaimVerificationResource($verification->load('parcel.booking')))->response()->setStatusCode(201);
    }

    #[Response(
        status: 409,
        description: 'The verification expired, was already used, or the parcel is not releasable.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'The claim verification expired. Scan the pickup QR again.', 'errors' => ['domain' => ['CLAIM_VERIFICATION_EXPIRED']]], ['message' => 'The claim verification is invalid or expired.', 'errors' => ['domain' => ['CLAIM_VERIFICATION_INVALID']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['DEFERRED_COD_REIMBURSEMENT_REQUIRED']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['COURIER_SETTLEMENT_REQUIRED']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['COURIER_SETTLEMENT_REFUND_UNRESOLVED']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['PAYMENT_DISPUTE_GATE_BLOCKED']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['SERVICE_FEE_PAYMENT_REQUIRED']]], ['message' => 'The parcel is not eligible for release.', 'errors' => ['domain' => ['CLAIM_RELEASE_INELIGIBLE']]], ['message' => 'The held parcel capacity is inconsistent.', 'errors' => ['domain' => ['BOOKING_INVALID_TRANSITION']]]],
    )]
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function complete(IdempotentRequest $request, int $verification, CompleteClaimVerification $action): ClaimVerificationResource
    {
        $owner = StoreOwnerProfile::query()->where('user_id', $request->user()->id)->first();
        abort_unless($owner, 403);
        $model = ClaimVerification::query()->where('verified_by_store_owner_profile_id', $owner->id)->findOrFail($verification);
        Gate::authorize('complete', $model);

        return new ClaimVerificationResource($action->handle($owner, $model, $request->idempotencyKey()));
    }
}
