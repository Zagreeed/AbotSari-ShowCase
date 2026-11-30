<?php

use App\Enums\CreditLedgerEntryType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\CreditPlan;
use App\Models\PricingPolicy;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\StoreDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/** A pending application with all four approvable documents and no factory credit. */
function welcomeApplication(): array
{
    Storage::fake('local');
    $store = Store::factory()->create([
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
        'reviewed_at' => null,
    ]);
    $store->documents()->delete();
    $store->creditLedgerEntries()->delete();
    $documentIds = [];
    foreach (DocumentType::cases() as $type) {
        $path = "store-documents/{$store->id}/{$type->value}.jpg";
        Storage::disk('local')->put($path, 'private');
        $file = PrivateFile::create([
            'uploaded_by_user_id' => $store->owner->user_id,
            'disk' => 'local', 'path' => $path, 'original_name' => "{$type->value}.jpg",
            'mime_type' => 'image/jpeg', 'size_bytes' => 7, 'checksum_sha256' => hash('sha256', 'private'),
        ]);
        $documentIds[] = StoreDocument::create([
            'store_id' => $store->id, 'private_file_id' => $file->id,
            'document_type' => $type, 'review_status' => DocumentReviewStatus::Pending,
            'expires_on' => now()->addYear()->toDateString(),
        ])->id;
    }

    return [$store, $documentIds];
}

function approveWelcomeApplication(Store $store, array $documentIds, string $token, string $key): TestResponse
{
    return test()->withToken($token)->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $documentIds]);
}

it('S8 approval grants exactly one welcome-grant entry of five and a replay adds none', function () {
    [$store, $documentIds] = welcomeApplication();
    $token = adminToken(administrator());

    approveWelcomeApplication($store, $documentIds, $token, 'welcome-approve')->assertOk();
    approveWelcomeApplication($store, $documentIds, $token, 'welcome-approve')->assertOk();
    // A fresh key is a new request, which the approved application refuses.
    approveWelcomeApplication($store, $documentIds, $token, 'welcome-approve-again')->assertStatus(409);

    $grant = $store->creditLedgerEntries()->sole();
    expect($grant->source_key)->toBe("welcome-grant:{$store->id}")
        ->and($grant->entry_type)->toBe(CreditLedgerEntryType::WelcomeCredit)
        ->and($grant->delta)->toBe(5)
        ->and($grant->metadata)->toBe(['policy_version' => 1]);
    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/access-status')
        ->assertOk()->assertJsonPath('data.credit_balance', 5);
});

it('a zero welcome_credits policy creates no entry', function () {
    PricingPolicy::factory()->create(['welcome_credits' => 0]);
    [$store, $documentIds] = welcomeApplication();

    approveWelcomeApplication($store, $documentIds, adminToken(administrator()), 'no-welcome')->assertOk();

    expect($store->creditLedgerEntries()->count())->toBe(0);
    test()->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/store-application')
        ->assertOk()->assertJsonPath('data.welcome_credits', 0);
});

it('the grant uses the policy in force at approval', function () {
    [$store, $documentIds] = welcomeApplication();
    PricingPolicy::factory()->create(['welcome_credits' => 12]);

    approveWelcomeApplication($store, $documentIds, adminToken(administrator()), 'twelve-welcome')->assertOk();

    expect($store->creditLedgerEntries()->sole()->delta)->toBe(12)
        ->and($store->creditLedgerEntries()->sole()->metadata)->toBe(['policy_version' => 2]);
});

it('launch packs can be created through the admin API', function () {
    $token = adminToken(administrator());
    $packs = [['sakto', 'Sakto', 15, '99.00'], ['suki', 'Suki', 35, '199.00'], ['bossing', 'Bossing', 80, '399.00']];

    foreach ($packs as [$code, $name, $credits, $price]) {
        $this->withToken($token)->withHeader('Idempotency-Key', "launch-pack-{$code}")
            ->postJson('/api/v1/admin/plans', ['code' => $code, 'name' => $name, 'parcel_credits' => $credits, 'price' => $price])
            ->assertCreated()->assertJsonPath('data.parcel_credits', $credits)->assertJsonPath('data.price', $price);
    }

    expect(CreditPlan::query()->orderBy('price')->pluck('code')->all())->toBe(['sakto', 'suki', 'bossing']);
});

it('shows an approved owner the credits actually granted, not a later policy', function () {
    [$store, $documentIds] = welcomeApplication();
    PricingPolicy::factory()->create(['welcome_credits' => 9]);
    approveWelcomeApplication($store, $documentIds, adminToken(administrator()), 'nine-welcome')->assertOk();
    PricingPolicy::factory()->create(['welcome_credits' => 3]);

    test()->withToken(bookingActor($store->owner->user))->getJson('/api/v1/store-owner/store-application')
        ->assertOk()
        ->assertJsonPath('data.status', 'approved')
        ->assertJsonPath('data.welcome_credits', 9);
});
