<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\VerifyContactRequest;
use App\Http\Resources\UserResource;
use App\Services\Auth\AuthenticationService;
use App\Services\Auth\EmailVerificationService;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuthController extends Controller
{
    public function __construct(private readonly AuthenticationService $service) {}

    public function registerShopper(RegisterRequest $request): JsonResponse
    {
        return $this->registerForRole($request, UserRole::Shopper);
    }

    public function registerStoreOwner(RegisterRequest $request): JsonResponse
    {
        return $this->registerForRole($request, UserRole::StoreOwner);
    }

    #[Response(
        status: 403,
        description: 'The password is right but the account is the other role than the sign-in page sent in `role`. No token is issued.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'This account belongs to a different sign-in.', 'errors' => ['domain' => ['ACCOUNT_ROLE_MISMATCH']]]],
    )]
    public function login(LoginRequest $request): JsonResponse
    {
        $result = $this->service->login($request->toData());

        return (new UserResource($result['user']))->additional(['token' => $result['token']])->response();
    }

    public function logout(): JsonResponse
    {
        $user = request()->user();
        $token = $user->currentAccessToken();
        // Revoke first: the token FK nulls on delete, losing which device this session registered.
        if ($token?->id) {
            $user->devices()->where('personal_access_token_id', $token->id)->update(['revoked_at' => now()]);
        }
        $token?->delete();

        return response()->json(['message' => 'Logged out.']);
    }

    public function logoutAll(): JsonResponse
    {
        DB::transaction(function (): void {
            request()->user()->devices()->update(['revoked_at' => now()]);
            request()->user()->tokens()->delete();
        });

        return response()->json(['message' => 'All sessions were logged out.']);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $this->service->forgotPassword($request->string('email')->toString());

        return response()->json(['message' => 'If the account exists, password reset instructions have been sent.'], 202);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->service->resetPassword($request->validated());

        return response()->json(['message' => 'Password reset successfully.']);
    }

    public function verifyContact(VerifyContactRequest $request, EmailVerificationService $verification): UserResource
    {
        return new UserResource($verification->verify($request->user(), $request->string('code')->toString()));
    }

    public function resendVerification(Request $request, EmailVerificationService $verification): JsonResponse
    {
        $verification->issue($request->user());

        return response()->json(['message' => 'A new verification code was sent.']);
    }

    private function registerForRole(RegisterRequest $request, UserRole $role): JsonResponse
    {
        $data = $request->toData($role);
        $user = $this->service->register($data);

        return (new UserResource($user))->additional(['token' => $user->createToken($data->deviceName)->plainTextToken])->response()->setStatusCode(201);
    }
}
