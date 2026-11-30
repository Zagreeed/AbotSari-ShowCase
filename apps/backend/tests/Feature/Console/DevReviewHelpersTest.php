<?php

use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('seeds applications in every review state through the real actions', function () {
    Storage::fake('local');
    config(['private-files.driver' => 'local']);
    administrator();

    $this->artisan('applications:dev-seed')->assertSuccessful();

    $counts = Store::query()->get()->countBy(fn (Store $store): string => $store->application_status->value);
    expect($counts->all())->toEqual(['pending_review' => 5, 'changes_requested' => 2, 'approved' => 2, 'rejected' => 1])
        ->and(Store::query()->where('listing_status', StoreListingStatus::Active)->count())->toBe(1)
        ->and(Store::query()->where('application_status', StoreApplicationStatus::PendingReview)->whereHas('documents', fn ($query) => $query->whereDate('expires_on', '<', now()))->count())->toBe(1);
});

it('prints an admin token that opens the console', function () {
    administrator(['email' => 'dev-admin@example.test']);

    $this->artisan('admin:dev-session', ['email' => 'dev-admin@example.test'])->assertSuccessful();
    $this->artisan('admin:dev-session', ['email' => 'nobody@example.test'])->assertFailed();
});

it('refuses to run the dev helpers outside local and testing', function () {
    app()->detectEnvironment(fn () => 'production');

    $this->artisan('applications:dev-seed')->assertFailed();
    $this->artisan('admin:dev-session')->assertFailed();
});
