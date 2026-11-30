<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminLoginRequest;
use App\Http\Requests\Admin\VerifyAdminOtpRequest;
use App\Http\Resources\UserResource;
use App\Services\Admin\AdminAuthenticationService;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminAuthController extends Controller
{
    #[ApiResponse(429, 'Too many sign-in attempts; the Retry-After header gives the wait in seconds.')]
    public function login(AdminLoginRequest $request, AdminAuthenticationService $service): JsonResponse
    {
        $challenge = $service->challenge($request->validated('email'), $request->ip());

        return response()->json(['data' => [
            'challenge_id' => $challenge->id,
            'expires_at' => $challenge->expires_at->toIso8601String(),
        ]], 202);
    }

    #[ApiResponse(429, 'Too many code attempts; the Retry-After header gives the wait in seconds.')]
    public function verifyOtp(VerifyAdminOtpRequest $request, AdminAuthenticationService $service): JsonResponse
    {
        $result = $service->verify(
            $request->validated('challenge_id'),
            $request->validated('otp'),
            $request->validated('device_name'),
            $request->ip(),
        );

        return (new UserResource($result['user']))->additional([
            'token' => $result['token'],
            'expires_at' => $result['expires_at'],
        ])->response();
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Administrator session ended.']);
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->user()->load('administratorProfile'));
    }
}
