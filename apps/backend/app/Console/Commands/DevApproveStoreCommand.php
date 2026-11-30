<?php

namespace App\Console\Commands;

use App\Models\AdministratorProfile;
use App\Models\User;
use App\Services\Admin\StoreApplicationReviewService;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Local stand-in for the administrator review there is no UI for. It drives the same audited,
 * transactional review and listing services the admin API uses; it adds no decision logic of its own.
 */
class DevApproveStoreCommand extends Command
{
    protected $signature = 'store:dev-approve {email : The store owner\'s email}
        {--reject= : Reject with this reason instead}
        {--changes= : Request changes to every document with this reason instead}';

    protected $description = 'Local only: decide a submitted store application (needs a provisioned admin; approve also activates the listing)';

    public function handle(StoreApplicationReviewService $review): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('store:dev-approve only runs in the local or testing environment.');

            return self::FAILURE;
        }

        $store = User::query()->where('email', strtolower((string) $this->argument('email')))
            ->first()?->storeOwnerProfile?->currentStore;
        if (! $store) {
            $this->error('No store application found for that email.');

            return self::FAILURE;
        }
        $admin = AdministratorProfile::query()->with('user')->first();
        if (! $admin) {
            $this->error('No administrator exists. Run php artisan admin:provision first.');

            return self::FAILURE;
        }

        if ($reason = $this->option('reject')) {
            $review->reject($admin, $store, $reason, (string) Str::uuid());
            $this->info("Rejected {$store->name}.");
        } elseif ($reason = $this->option('changes')) {
            $review->requestChanges($admin, $store, $reason, $store->documents()->pluck('id')->all(), (string) Str::uuid());
            $this->info("Requested changes to {$store->name}.");
        } else {
            $review->approve($admin, $store, $store->documents()->pluck('id')->all(), (string) Str::uuid());
            $this->info("Approved and listed {$store->name}.");
        }

        return self::SUCCESS;
    }
}
