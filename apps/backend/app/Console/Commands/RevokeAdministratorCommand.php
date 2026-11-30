<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class RevokeAdministratorCommand extends Command
{
    protected $signature = 'admin:revoke {email?}';

    protected $description = 'Interactively revoke an administrator and end all of their sessions';

    public function handle(AuditRecorder $audit): int
    {
        $email = strtolower(trim((string) ($this->argument('email') ?: $this->ask('Administrator email'))));
        $administrator = User::query()->where('email', $email)->where('role', UserRole::Administrator->value)->first();
        if (! $administrator) {
            $this->error('Administrator not found.');

            return self::FAILURE;
        }
        if (! $administrator->is_active) {
            $this->info('This administrator is already revoked.');

            return self::SUCCESS;
        }
        if (! $this->confirm("Revoke administrator access for {$administrator->email}?")) {
            $this->info('Nothing changed.');

            return self::SUCCESS;
        }

        DB::transaction(function () use ($administrator, $audit): void {
            $administrator->update(['is_active' => false, 'deactivated_at' => now()]);
            // As on a user's reset: a revoked device gets no more pushes once its token is gone.
            $administrator->devices()->whereNull('revoked_at')->update(['revoked_at' => now()]);
            $administrator->tokens()->delete();
            $audit->record($administrator, $administrator, 'administrator.revoked', metadata: [
                'sessions_revoked' => true,
                'source' => 'console',
            ]);
        });
        $this->info('Administrator revoked and sessions ended.');

        return self::SUCCESS;
    }
}
