<?php

namespace App\Services\Auth;

use App\Data\Auth\LoginData;
use App\Data\Auth\RegisterData;
use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class AuthenticationService
{
    private const DUMMY_PASSWORD_HASH = '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';

    public function __construct(private readonly EmailVerificationService $verification, private readonly AuditRecorder $audit) {}

    public function register(RegisterData $data): User
    {
        $user = DB::transaction(function () use ($data): User {
            $user = User::create([
                'role' => $data->role,
                'first_name' => $data->firstName,
                'last_name' => $data->lastName,
                'email' => $data->email,
                'mobile_number' => $data->mobileNumber,
                'password' => $data->password,
                'is_active' => true,
            ]);

            if ($data->role === UserRole::Shopper) {
                $user->shopperProfile()->create();
            } else {
                $user->storeOwnerProfile()->create();
            }

            $this->audit->record($user, $user, 'account.registered', metadata: ['role' => $data->role->value]);

            return $user->load(['shopperProfile', 'storeOwnerProfile']);
        });
        $this->verification->issue($user);

        return $user;
    }

    /** @return array{user: User, token: string} */
    public function login(LoginData $data): array
    {
        $user = User::query()->where('email', $data->email)->first();
        $passwordIsValid = Hash::check($data->password, $user?->password ?? self::DUMMY_PASSWORD_HASH);

        abort_unless($passwordIsValid && $user && $user->role !== UserRole::Administrator && $user->is_active, 401, 'Invalid credentials.');
        // Only after the password checks out, so it reveals nothing to someone without it; before
        // createToken, so the wrong sign-in page never gets a session.
        if ($user->role !== $data->role) {
            throw new BusinessRuleException('ACCOUNT_ROLE_MISMATCH', 'This account belongs to a different sign-in.', 403);
        }

        return ['user' => $user->load(['shopperProfile', 'storeOwnerProfile']), 'token' => $user->createToken($data->deviceName)->plainTextToken];
    }

    public function forgotPassword(string $email): void
    {
        $user = User::query()->where('email', $email)->where('role', '!=', UserRole::Administrator->value)->where('is_active', true)->first();
        if ($user) {
            Password::sendResetLink(['email' => $email]);
            $this->audit->record($user, $user, 'account.password_reset_requested');
        }
    }

    /** @param array{token: string, email: string, password: string, password_confirmation: string} $credentials */
    public function resetPassword(array $credentials): void
    {
        if (! User::query()->where('email', $credentials['email'])->where('role', '!=', UserRole::Administrator->value)->where('is_active', true)->exists()) {
            throw ValidationException::withMessages(['email' => [trans(Password::INVALID_TOKEN)]]);
        }
        // One transaction: a failure part-way leaves the old password, sessions and devices as they
        // were, and the reset link (deleted by the broker only after this returns) still works.
        $status = Password::reset($credentials, fn (User $user, string $password) => DB::transaction(function () use ($user, $password): void {
            $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
            // Revoke first: deleting the tokens only nulls each device's token link, and pushes go to
            // every unrevoked device, so an old or stolen phone would keep receiving them.
            $devices = $user->devices()->whereNull('revoked_at')->update(['revoked_at' => now()]);
            $sessions = $user->tokens()->delete();
            event(new PasswordReset($user));
            $this->audit->record($user, $user, 'account.password_reset', metadata: ['sessions_revoked' => $sessions, 'devices_revoked' => $devices]);
        }));
        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => [trans($status)]]);
        }
    }
}
