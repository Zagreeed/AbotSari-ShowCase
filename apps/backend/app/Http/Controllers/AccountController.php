<?php

namespace App\Http\Controllers;

use App\Exceptions\BusinessRuleException;
use App\Http\Requests\Account\RegisterDeviceRequest;
use App\Http\Requests\Account\UpdateProfileRequest;
use App\Http\Resources\DeviceResource;
use App\Http\Resources\UserResource;
use App\Services\Account\AccountService;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;

class AccountController extends Controller
{
    public function __construct(private readonly AccountService $service) {}

    public function show(): UserResource
    {
        return new UserResource(request()->user()->load(['shopperProfile', 'storeOwnerProfile']));
    }

    public function update(UpdateProfileRequest $request): UserResource
    {
        return new UserResource($this->service->updateProfile($request->user(), $request->toData()));
    }

    #[Response(
        status: 409,
        description: 'Something still needs the account. `reasons` names each blocker: non_terminal_bookings, held_parcels, unpaid_payments or deferred_cod for a shopper.',
        type: 'array{message: string, errors: array{domain: list<string>, reasons: list<string>}}',
        examples: [['message' => 'The account has unresolved operational or payment obligations.', 'errors' => ['domain' => ['ACCOUNT_DEACTIVATION_BLOCKED'], 'reasons' => ['non_terminal_bookings']]]],
    )]
    public function deactivate(): JsonResponse
    {
        try {
            $this->service->deactivate(request()->user());
        } catch (BusinessRuleException $exception) {
            if ($exception->errorCode !== 'ACCOUNT_DEACTIVATION_BLOCKED') {
                throw $exception;
            }
            // The blocking reasons are fixed strings from DeactivationGuard; the app turns each into a line of copy.
            $payload = $exception->payload();
            $payload['errors']['reasons'] = $exception->metadata['reasons'] ?? [];

            return response()->json($payload, 409);
        }

        return response()->json(['message' => 'Account deactivated.']);
    }

    #[Response(
        status: 409,
        description: 'The device ownership lock is currently held by registration or dispatch.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'Device registration is already in progress.', 'errors' => ['domain' => ['DEVICE_REGISTRATION_BUSY']]]],
    )]
    public function device(RegisterDeviceRequest $request): JsonResponse
    {
        return (new DeviceResource($this->service->registerDevice($request->user(), $request->toData())))->response()->setStatusCode(201);
    }

    public function destroyDevice(int $device): JsonResponse
    {
        $this->service->deleteDevice(request()->user(), $device);

        return response()->json(['message' => 'Device removed.']);
    }
}
