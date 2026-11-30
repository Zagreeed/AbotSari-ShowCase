<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Console\Command;

class ListAdministratorsCommand extends Command
{
    protected $signature = 'admin:list';

    protected $description = 'List administrators, whether they can sign in, and when they last did';

    public function handle(): int
    {
        $rows = User::query()->with('administratorProfile')->where('role', UserRole::Administrator->value)->orderBy('email')->get()
            ->map(fn (User $user): array => [
                $user->email,
                trim("{$user->first_name} {$user->last_name}"),
                $user->is_active ? 'yes' : 'revoked',
                // verify() stamps this on every successful code sign-in.
                $user->administratorProfile?->mfa_confirmed_at?->toDateTimeString() ?? 'never',
            ]);
        $this->table(['Email', 'Name', 'Active', 'Last sign-in'], $rows);

        return self::SUCCESS;
    }
}
