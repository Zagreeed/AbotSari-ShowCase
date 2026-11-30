<?php

namespace App\Console\Commands;

use App\Models\AdministratorProfile;
use App\Models\User;
use Illuminate\Console\Command;

/** Local stand-in for the emailed sign-in code, so a browser script can open the console directly. */
class DevAdminSessionCommand extends Command
{
    protected $signature = 'admin:dev-session {email? : An administrator email; the first administrator when left out}';

    protected $description = 'Local only: print an 8-hour admin console token';

    public function handle(): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('admin:dev-session only runs in the local or testing environment.');

            return self::FAILURE;
        }
        $email = $this->argument('email');
        $user = $email
            ? User::query()->where('email', strtolower((string) $email))->whereHas('administratorProfile')->first()
            : AdministratorProfile::query()->with('user')->first()?->user;
        if (! $user || ! $user->is_active) {
            $this->error('No active administrator found. Run php artisan admin:provision first.');

            return self::FAILURE;
        }

        $expiresAt = now()->addHours(8);
        $this->line((string) json_encode([
            'token' => $user->createToken('AbotSari Admin (dev)', ['admin'], $expiresAt)->plainTextToken,
            'expires_at' => $expiresAt->toIso8601String(),
        ]));

        return self::SUCCESS;
    }
}
