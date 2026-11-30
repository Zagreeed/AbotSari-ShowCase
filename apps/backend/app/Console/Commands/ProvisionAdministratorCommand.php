<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class ProvisionAdministratorCommand extends Command
{
    protected $signature = 'admin:provision {email?}';

    protected $description = 'Interactively provision a verified administrator, or restore a revoked one';

    public function handle(AuditRecorder $audit): int
    {
        $email = strtolower(trim((string) ($this->argument('email') ?: $this->ask('Email address'))));
        $revoked = User::query()->where('email', $email)->where('role', UserRole::Administrator->value)->where('is_active', false)->first();
        if ($revoked) {
            return $this->restore($revoked, $audit);
        }

        $firstName = trim((string) $this->ask('First name'));
        $lastName = trim((string) $this->ask('Last name'));
        $validator = Validator::make(compact('email', 'firstName', 'lastName'), [
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'firstName' => ['required', 'string', 'max:150'],
            'lastName' => ['required', 'string', 'max:150'],
        ]);
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        DB::transaction(function () use ($email, $firstName, $lastName, $audit): void {
            $user = User::create([
                'role' => UserRole::Administrator,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'email' => $email,
                'email_verified_at' => now(),
                // Administrators sign in with an emailed code only; this password is never usable.
                'password' => Str::random(64),
                'is_active' => true,
            ]);
            $user->administratorProfile()->create(['mfa_required' => true]);
            $audit->record($user, $user, 'administrator.provisioned', metadata: ['source' => 'console']);
        });
        $this->info('Administrator provisioned. They sign in with a code sent to this email.');

        return self::SUCCESS;
    }

    private function restore(User $administrator, AuditRecorder $audit): int
    {
        if (! $this->confirm("Restore administrator access for {$administrator->email}?")) {
            $this->info('Nothing changed.');

            return self::SUCCESS;
        }

        DB::transaction(function () use ($administrator, $audit): void {
            $administrator->update(['is_active' => true, 'deactivated_at' => null]);
            $audit->record($administrator, $administrator, 'administrator.restored', metadata: ['source' => 'console']);
        });
        $this->info('Administrator access restored.');

        return self::SUCCESS;
    }
}
