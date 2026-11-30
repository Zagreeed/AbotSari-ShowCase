<?php

use App\Enums\CreditLedgerEntryType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\StoreDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function devPendingStore(): Store
{
    $store = Store::factory()->create([
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
        'reviewed_at' => null,
    ]);
    $store->creditLedgerEntries()->delete();
    foreach (DocumentType::cases() as $type) {
        $file = PrivateFile::create([
            'uploaded_by_user_id' => $store->owner->user_id,
            'disk' => 'local', 'path' => "store-documents/{$store->id}/{$type->value}.jpg",
            'original_name' => "{$type->value}.jpg", 'mime_type' => 'image/jpeg', 'size_bytes' => 7,
        ]);
        StoreDocument::create([
            'store_id' => $store->id, 'private_file_id' => $file->id,
            'document_type' => $type, 'review_status' => DocumentReviewStatus::Pending,
        ]);
    }

    return $store;
}

it('approves through the review service, lists the store, and grants welcome credits once', function () {
    administrator();
    $store = devPendingStore();

    $this->artisan('store:dev-approve', ['email' => $store->owner->user->email])->assertSuccessful();

    $store->refresh();
    expect($store->application_status)->toBe(StoreApplicationStatus::Approved)
        ->and($store->listing_status)->toBe(StoreListingStatus::Active)
        ->and($store->creditLedgerEntries()->where('entry_type', CreditLedgerEntryType::WelcomeCredit)->count())->toBe(1);
});

it('requests changes on every document', function () {
    administrator();
    $store = devPendingStore();

    $this->artisan('store:dev-approve', ['email' => $store->owner->user->email, '--changes' => 'Photos are blurry.'])
        ->assertSuccessful();

    expect($store->refresh()->application_status)->toBe(StoreApplicationStatus::ChangesRequested)
        ->and($store->documents()->where('review_status', DocumentReviewStatus::Rejected)->count())->toBe(4);
});

it('refuses outside local and testing', function () {
    administrator();
    $store = devPendingStore();
    app()->detectEnvironment(fn () => 'production');

    $this->artisan('store:dev-approve', ['email' => $store->owner->user->email])->assertFailed();

    expect($store->refresh()->application_status)->toBe(StoreApplicationStatus::PendingReview);
});
