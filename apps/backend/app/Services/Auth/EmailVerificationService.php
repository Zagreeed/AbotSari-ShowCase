<?php

namespace App\Services\Auth;

use App\Exceptions\BusinessRuleException;
use App\Models\EmailVerificationCode;
use App\Models\User;
use App\Notifications\EmailVerificationCodeNotification;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class EmailVerificationService
{
    public function __construct(private readonly AuditRecorder $audit) {}

    public function issue(User $user): void
    {
        if ($user->email_verified_at) {
            return;
        }
        $code = (string) random_int(100000, 999999);
        $expiresAt = now()->addMinutes((int) config('commercial.verification.minutes'));
        DB::transaction(function () use ($user, $code, $expiresAt): void {
            EmailVerificationCode::updateOrCreate(['user_id' => $user->id], [
                'code_hash' => Hash::make($code),
                'attempts' => 0,
                'expires_at' => $expiresAt,
            ]);
            $this->audit->record($user, $user, 'account.verification.sent');
            DB::afterCommit(fn () => $user->notify(new EmailVerificationCodeNotification($code, $expiresAt)));
        });
    }

    public function verify(User $user, string $code): User
    {
        $result = DB::transaction(function () use ($user, $code): array {
            $record = EmailVerificationCode::query()->where('user_id', $user->id)->lockForUpdate()->first();
            if (! $record || $record->expires_at->isPast()) {
                $this->audit->record($user, $user, 'account.verification.failed', 'failed', ['reason' => 'expired_or_missing']);

                return ['error' => ['VERIFICATION_CODE_EXPIRED', 'The verification code is missing or expired.', 409]];
            }
            if ($record->attempts >= (int) config('commercial.verification.attempts')) {
                $this->audit->record($user, $user, 'account.verification.failed', 'failed', ['reason' => 'attempt_limit']);

                return ['error' => ['VERIFICATION_ATTEMPTS_EXCEEDED', 'The verification attempt limit has been reached.', 429]];
            }
            if (! Hash::check($code, $record->code_hash)) {
                $record->increment('attempts');
                $this->audit->record($user, $user, 'account.verification.failed', 'failed', ['reason' => 'invalid_code', 'attempts' => $record->attempts]);

                return ['error' => ['VERIFICATION_CODE_INVALID', 'The verification code is invalid.', 422]];
            }

            $user->forceFill(['email_verified_at' => now()])->save();
            $record->delete();
            $this->audit->record($user, $user, 'account.verified');

            return ['user' => $user->fresh()];
        });

        if (isset($result['error'])) {
            throw new BusinessRuleException($result['error'][0], $result['error'][1], $result['error'][2]);
        }

        return $result['user'];
    }
}
