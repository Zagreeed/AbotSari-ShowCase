<?php

namespace App\Http\Controllers;

use App\Actions\Claim\RegenerateClaimCredential;
use App\Enums\ClaimCredentialStatus;
use App\Exceptions\BusinessRuleException;
use App\Http\Requests\Booking\IdempotentRequest;
use App\Http\Resources\ClaimCredentialResource;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ClaimCredentialController extends Controller
{
    public function show(Request $request, int $booking, int $parcel): ClaimCredentialResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->findOrFail($booking);
        Gate::authorize('updateAsShopper', $model);
        $parcelModel = $model->parcels()->findOrFail($parcel);
        $credential = $parcelModel->claimCredentials()->where('status', ClaimCredentialStatus::Active->value)->latest('generation')->first();
        if (! $credential) {
            throw new BusinessRuleException('CLAIM_QR_NOT_READY', 'A claim credential is not ready for this booking.', 409);
        }
        if ($credential->expires_at->isPast()) {
            throw new BusinessRuleException('CLAIM_QR_EXPIRED', 'The claim credential has expired.', 409);
        }

        return new ClaimCredentialResource($credential);
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    public function regenerate(IdempotentRequest $request, int $booking, int $parcel, RegenerateClaimCredential $action): ClaimCredentialResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->findOrFail($booking);
        Gate::authorize('updateAsShopper', $model);
        $parcelModel = $model->parcels()->findOrFail($parcel);

        return new ClaimCredentialResource($action->handle($request->user(), $model, $parcelModel, $request->idempotencyKey()));
    }
}
