<?php

namespace App\Services\Admin;

use App\Enums\UserRole;
use App\Models\AdministratorLoginChallenge;
use App\Models\User;
use App\Notifications\AdminLoginOtp;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class AdminAuthenticationService
{
    public function __construct(private readonly AuditRecorder $audit) {}

    public function challenge(string $email, ?string $ipAddress): AdministratorLoginChallenge
    {
        $user = User::query()->with('administratorProfile')->where('email', $email)->first();
        if (! $this->eligible($user)) {
            // Same response as a real challenge so the endpoint never reveals who is an administrator;
            // the id exists nowhere, so verifying it fails like any expired challenge.
            // ponytail: only the real path writes a row, so timing differs slightly; add a fixed minimum delay if that matters.
            return (new AdministratorLoginChallenge)->forceFill(['id' => (string) Str::uuid(), 'expires_at' => now()->addMinutes(10)]);
        }

        $code = (string) random_int(100000, 999999);
        $challenge = DB::transaction(function () use ($user, $code, $ipAddress): AdministratorLoginChallenge {
            $challenge = $user->administratorLoginChallenges()->create([
                'code_hash' => Hash::make($code),
                'expires_at' => now()->addMinutes(10),
                'ip_address' => $ipAddress,
            ]);
            // The subject is the user, not the challenge: audit_logs.subject_id is an integer column and a
            // challenge id is a UUID, which MySQL rejects (SQLite in the tests would not notice).
            $this->audit->record($user, $user, 'administrator.login_challenge_issued', metadata: ['challenge_id' => $challenge->id]);
            DB::afterCommit(fn () => $user->notify(new AdminLoginOtp($code, $challenge->expires_at->toIso8601String(), $challenge->id)));

            return $challenge;
        });

        return $challenge;
    }

    /** @return array{user: User, token: string, expires_at: string} */
    public function verify(string $challengeId, string $code, string $deviceName, ?string $ipAddress): array
    {
        $result = DB::transaction(function () use ($challengeId, $code, $deviceName, $ipAddress): array {
            $challenge = AdministratorLoginChallenge::query()->with('user.administratorProfile')->lockForUpdate()->find($challengeId);
            if (! $challenge || $challenge->consumed_at || $challenge->expires_at->isPast() || $challenge->attempts >= 5 || ! $this->eligible($challenge->user)) {
                return ['error' => 'This administrator login challenge is invalid or expired.'];
            }
            if ($challenge->ip_address && $ipAddress && ! hash_equals($challenge->ip_address, $ipAddress)) {
                return ['error' => 'This administrator login challenge cannot be used from this address.'];
            }
            if (! Hash::check($code, $challenge->code_hash)) {
                $challenge->increment('attempts');

                return ['error' => 'The administrator login code is invalid.'];
            }

            $expiresAt = now()->addHours(8);
            $challenge->update(['consumed_at' => now()]);
            $challenge->user->administratorProfile->update(['mfa_confirmed_at' => now()]);
            $token = $challenge->user->createToken($deviceName, ['admin'], $expiresAt)->plainTextToken;
            $this->audit->record($challenge->user, $challenge->user, 'administrator.login_completed');

            return [
                'user' => $challenge->user->load('administratorProfile'),
                'token' => $token,
                'expires_at' => $expiresAt->toIso8601String(),
            ];
        }, 3);

        if (isset($result['error'])) {
            throw ValidationException::withMessages(['otp' => [$result['error']]]);
        }

        return $result;
    }

    private function eligible(?User $user): bool
    {
        return $user !== null
            && $user->role === UserRole::Administrator
            && $user->is_active
            && $user->email_verified_at !== null
            && $user->administratorProfile !== null;
    }
}
