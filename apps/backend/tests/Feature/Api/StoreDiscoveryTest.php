<?php

use App\Enums\CreditLedgerEntryType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\PrivateFile;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StorePaymentMethod;
use App\Models\StoreSetting;
use App\Models\User;
use App\Services\StoreDiscoveryService;
use App\Services\StoreEligibilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function discoveryShopper(): array
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return [$user, bookingActor($user)];
}

it('requires an active shopper or owner and validates discovery context', function () {
    $this->getJson('/api/v1/stores')->assertUnauthorized();
    $this->getJson('/api/v1/stores/1/photo')->assertUnauthorized();
    $admin = User::factory()->administrator()->create();
    $admin->administratorProfile()->create();
    $this->withToken(bookingActor($admin))->getJson('/api/v1/stores')->assertForbidden();

    [, $token] = discoveryShopper();
    $this->withToken($token)->getJson('/api/v1/stores?lat=14.6')->assertUnprocessable()->assertJsonValidationErrors('lng');
    $this->withToken($token)->getJson('/api/v1/stores?radius_km=51')->assertUnprocessable()->assertJsonValidationErrors('radius_km');
    $this->withToken($token)->getJson('/api/v1/stores?deferred_cod=true')->assertUnprocessable()->assertJsonValidationErrors('cod_amount');
});

it('finds nearby eligible stores in distance order and hides ineligible listings', function () {
    [, $token] = discoveryShopper();
    $near = Store::factory()->create(['name' => 'Near', 'latitude' => 14.6000, 'longitude' => 121.0000]);
    $far = Store::factory()->create(['name' => 'Far', 'latitude' => 14.6200, 'longitude' => 121.0000]);
    Store::factory()->create(['name' => 'Outside', 'latitude' => 15.0000, 'longitude' => 121.0000]);
    Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, 'latitude' => 14.6001, 'longitude' => 121.0000]);
    Store::factory()->create(['listing_status' => StoreListingStatus::Inactive, 'latitude' => 14.6002, 'longitude' => 121.0000]);
    $inactiveOwnerStore = Store::factory()->create(['latitude' => 14.6003, 'longitude' => 121.0000]);
    $inactiveOwnerStore->owner->user->update(['is_active' => false]);

    $response = $this->withToken($token)->getJson('/api/v1/stores?lat=14.6&lng=121&radius_km=5')
        ->assertOk()->assertJsonCount(2, 'data');
    expect($response->json('data.0.id'))->toBe($near->id)
        ->and($response->json('data.1.id'))->toBe($far->id)
        ->and($response->json('data.0.distance_km'))->toBeLessThan($response->json('data.1.distance_km'));
});

it('keeps an approved store off the map until its owner opens it from setup', function () {
    [$shopper] = discoveryShopper();
    $store = Store::factory()->unsetup()->create(['latitude' => 14.6000, 'longitude' => 121.0000]);

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/stores?lat=14.6&lng=121&radius_km=5')->assertOk()->assertJsonCount(0, 'data');
    $this->withToken(bookingActor($shopper))->getJson("/api/v1/stores/{$store->id}")->assertNotFound();
    expect(app(StoreEligibilityService::class)->evaluate($store)->reasons)->toContain('setup_incomplete');

    // Every day saved closed (what editing another section first leaves behind) is not enough.
    foreach (range(1, 7) as $weekday) {
        $store->operatingHours()->create(['weekday' => $weekday, 'is_closed' => true]);
    }
    $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/store-owner/store/open')
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'STORE_HOURS_REQUIRED');
    expect($store->fresh()->setup_completed_at)->toBeNull();

    $store->operatingHours()->where('weekday', 1)->update(['is_closed' => false, 'opens_at' => '09:00', 'closes_at' => '18:00']);
    $opened = $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/store-owner/store/open')->assertOk()->json('data.setup_completed_at');
    expect($opened)->not->toBeNull()
        ->and(AuditLog::query()->where('action', 'store.setup.completed')->count())->toBe(1);
    $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/store-owner/store/open')->assertOk()->assertJsonPath('data.setup_completed_at', $opened);

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/stores?lat=14.6&lng=121&radius_km=5')->assertOk()->assertJsonPath('data.0.id', $store->id);
    $this->withToken(bookingActor($shopper))->postJson('/api/v1/store-owner/store/open')->assertForbidden();
});

it('puts a freshly approved store on the map once its owner opens it, with no separate listing step', function () {
    Storage::fake('local');
    [$shopper] = discoveryShopper();
    $store = Store::factory()->unsetup()->create([
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
        'reviewed_at' => null, 'latitude' => 14.6000, 'longitude' => 121.0000,
    ]);
    $documentIds = collect(DocumentType::cases())->map(function (DocumentType $type) use ($store): int {
        Storage::disk('local')->put("docs/{$type->value}.jpg", 'private');
        $file = PrivateFile::create([
            'uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => "docs/{$type->value}.jpg",
            'original_name' => "{$type->value}.jpg", 'mime_type' => 'image/jpeg', 'size_bytes' => 7,
        ]);

        return $store->documents()->create([
            'private_file_id' => $file->id, 'document_type' => $type,
            'review_status' => DocumentReviewStatus::Pending, 'expires_on' => now()->addYear(),
        ])->id;
    })->all();
    $store->operatingHours()->create(['weekday' => 1, 'is_closed' => false, 'opens_at' => '09:00', 'closes_at' => '18:00']);
    $map = fn () => $this->withToken(bookingActor($shopper))->getJson('/api/v1/stores?lat=14.6&lng=121&radius_km=5')->assertOk();

    $this->withToken(adminToken(administrator()))->withHeader('Idempotency-Key', 'approve-fresh-store')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $documentIds])->assertOk();
    expect($store->fresh()->listing_status)->toBe(StoreListingStatus::Active);
    $map()->assertJsonCount(0, 'data');

    $this->withToken(bookingActor($store->owner->user))->postJson('/api/v1/store-owner/store/open')->assertOk();
    $map()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $store->id);
});

it('returns stable capacity, payment, and deferred COD availability reasons', function () {
    [, $token] = discoveryShopper();
    $store = Store::factory()->create();
    $store->settings()->update(['max_parcel_capacity' => 2, 'current_parcel_count' => 1, 'reserved_parcel_count' => 1, 'deferred_cod_enabled' => false]);

    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/availability?payment_method=gcash&booking_type=on_demand&deferred_cod=true&cod_amount=500")
        ->assertOk()->assertJsonPath('data.is_bookable', false)
        ->assertJsonPath('data.unavailable_reasons.0', 'capacity_full')
        ->assertJsonFragment(['payment_method_unsupported'])
        ->assertJsonFragment(['deferred_cod_disabled']);

    $store->settings()->update(['current_parcel_count' => 0, 'reserved_parcel_count' => 0, 'deferred_cod_enabled' => true, 'max_deferred_cod_amount' => 100]);
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567', 'instructions' => 'Secret wallet instructions']);
    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/availability?payment_method=gcash&booking_type=on_demand&deferred_cod=true&cod_amount=500")
        ->assertOk()->assertJsonFragment(['deferred_cod_limit_exceeded']);
});

it('checks parcel credits for the whole parcel count the shopper means to book', function () {
    [, $token] = discoveryShopper();
    $store = Store::factory()->create();
    $store->creditLedgerEntries()->delete();
    $store->creditLedgerEntries()->create([
        'actor_user_id' => $store->owner->user_id, 'entry_type' => CreditLedgerEntryType::AdjustmentCredit,
        'delta' => 2, 'source_key' => "test-credit:{$store->id}", 'occurred_at' => now(),
    ]);
    $reasons = fn (string $query): array => $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/availability?booking_type=walk_in{$query}")
        ->assertOk()->json('data.unavailable_reasons');

    expect($reasons('&parcel_count=3'))->toContain('parcel_credits_exhausted')
        ->and($reasons('&parcel_count=2'))->not->toContain('parcel_credits_exhausted')
        ->and($reasons(''))->not->toContain('parcel_credits_exhausted');
    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/availability?parcel_count=6")
        ->assertUnprocessable()->assertJsonValidationErrors('parcel_count');
});

it('exposes only safe store fields and visible rating aggregates and pages', function () {
    [$shopper, $token] = discoveryShopper();
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => 'private-account', 'instructions' => 'private-instructions']);
    PrivateFile::create(['uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => 'secret/file.pdf', 'original_name' => 'secret.pdf', 'mime_type' => 'application/pdf', 'size_bytes' => 10]);
    $booking = Booking::factory()->create(['shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id]);
    Rating::factory()->create(['booking_id' => $booking->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id, 'score' => 5, 'comment' => 'Visible', 'is_visible' => true]);
    $hiddenBooking = Booking::factory()->create(['shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id]);
    Rating::factory()->create(['booking_id' => $hiddenBooking->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id, 'score' => 1, 'comment' => 'Hidden', 'is_visible' => false]);

    $details = $this->withToken($token)->getJson("/api/v1/stores/{$store->id}")->assertOk()
        ->assertJsonPath('data.ratings.average', 5)->assertJsonPath('data.ratings.count', 1)
        ->assertJsonMissing(['email' => $store->owner->user->email])
        ->assertJsonMissing(['account_identifier' => 'private-account'])
        ->assertJsonMissing(['path' => 'secret/file.pdf']);
    expect(json_encode($details->json(), JSON_THROW_ON_ERROR))->not->toContain('private-instructions');

    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/ratings?per_page=1")
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.comment', 'Visible')
        ->assertJsonMissing(['comment' => 'Hidden'])->assertJsonMissingPath('data.0.shopper_profile_id');
});

it('uses the same capacity eligibility for discovery and booking creation', function () {
    [$shopper, $token] = discoveryShopper();
    $store = Store::factory()->create();
    $store->settings()->update(['max_parcel_capacity' => 1, 'current_parcel_count' => 1]);

    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}/availability?payment_method=cash&booking_type=walk_in")
        ->assertOk()->assertJsonFragment(['capacity_full']);
    $payload = bookingPayload($store, 'walk_in');
    $this->withToken($token)->withHeader('Idempotency-Key', 'shared-eligibility-booking')
        ->postJson('/api/v1/bookings', $payload)
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'CAPACITY_EXCEEDED');
});

it('rechecks shared store eligibility when an owner accepts a pending booking', function () {
    [$shopper, $token] = discoveryShopper();
    $store = Store::factory()->create();
    $created = $this->withToken($token)->withHeader('Idempotency-Key', 'acceptance-eligibility-create')
        ->postJson('/api/v1/bookings', bookingPayload($store))->assertCreated();

    $store->paymentMethods()->where('method', 'gcash')->update(['is_enabled' => false]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'acceptance-eligibility-check')
        ->postJson("/api/v1/store-owner/bookings/{$created->json('data.id')}/accept")
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'STORE_NOT_BOOKABLE');
});

it('filters non-bookable stores before applying in-memory pagination', function () {
    [, $token] = discoveryShopper();
    Store::factory()->create();
    foreach (range(1, 2) as $index) {
        $store = Store::factory()->create(['name' => "Full {$index}"]);
        $store->settings()->update(['max_parcel_capacity' => 1, 'current_parcel_count' => 1]);
    }

    $response = $this->withToken($token)->getJson('/api/v1/stores?bookable=false&per_page=1')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.is_bookable', false);

    expect($response->json('data.0.unavailable_reasons'))->toContain('capacity_full');
});

it('rejects non-numeric public store route parameters before controller dispatch', function () {
    [, $token] = discoveryShopper();

    $this->withToken($token)->getJson('/api/v1/stores/not-a-number')->assertNotFound();
    $this->withToken($token)->getJson('/api/v1/stores/not-a-number/availability')->assertNotFound();
    $this->withToken($token)->getJson('/api/v1/stores/not-a-number/ratings')->assertNotFound();
});

it('calculates portable haversine distances in kilometers', function () {
    $distance = app(StoreDiscoveryService::class)->distanceKilometers(14.6000, 121.0000, 14.6100, 121.0000);

    expect($distance)->toBeGreaterThan(1.1)->toBeLessThan(1.12);
});

it('reports a missing owner relation instead of throwing during eligibility evaluation', function () {
    $store = new Store([
        'application_status' => StoreApplicationStatus::Approved,
        'listing_status' => StoreListingStatus::Active,
    ]);
    $store->setRelation('owner', null);
    $store->setRelation('settings', new StoreSetting([
        'max_parcel_capacity' => 5,
        'current_parcel_count' => 0,
        'reserved_parcel_count' => 0,
    ]));
    $store->setRelation('paymentMethods', new Collection([
        new StorePaymentMethod(['method' => 'cash', 'is_enabled' => true]),
    ]));

    $result = app(StoreEligibilityService::class)->evaluate($store);

    expect($result->isBookable)->toBeFalse()
        ->and($result->reasons)->toContain('owner_unavailable');
});

it('prioritizes general non-bookable reasons over capacity during booking creation', function () {
    [$shopper, $token] = discoveryShopper();
    $store = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview]);
    $store->settings()->update(['max_parcel_capacity' => 1, 'current_parcel_count' => 1]);
    $payload = bookingPayload($store, 'walk_in');

    $this->withToken($token)->withHeader('Idempotency-Key', 'general-before-capacity')
        ->postJson('/api/v1/bookings', $payload)
        ->assertUnprocessable()
        ->assertJsonPath('errors.domain.0', 'STORE_NOT_BOOKABLE');
});

it('serves only an approved storefront photo of a listed store to shoppers', function () {
    Storage::fake('local');
    [, $token] = discoveryShopper();
    $document = function (Store $store, DocumentType $type, DocumentReviewStatus $status, string $bytes) {
        $path = "private/{$store->id}/{$type->value}-{$status->value}.jpg";
        Storage::disk('local')->put($path, $bytes);
        $file = PrivateFile::create(['uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => $path, 'original_name' => 'photo.jpg', 'mime_type' => 'image/jpeg', 'size_bytes' => strlen($bytes)]);

        return $store->documents()->create(['private_file_id' => $file->id, 'document_type' => $type, 'review_status' => $status]);
    };

    $store = Store::factory()->create();
    $document($store, DocumentType::GovernmentId, DocumentReviewStatus::Approved, 'id-card');
    $document($store, DocumentType::StorePhoto, DocumentReviewStatus::Pending, 'pending-photo');
    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}")->assertOk()->assertJsonPath('data.has_photo', false);
    $this->withToken($token)->get("/api/v1/stores/{$store->id}/photo")->assertNotFound();

    $document($store, DocumentType::StorePhoto, DocumentReviewStatus::Approved, 'approved-photo');
    $this->withToken($token)->getJson("/api/v1/stores/{$store->id}")->assertOk()->assertJsonPath('data.has_photo', true);
    $this->withToken($token)->getJson('/api/v1/stores')->assertOk()->assertJsonPath('data.0.has_photo', true);
    expect($this->withToken($token)->get("/api/v1/stores/{$store->id}/photo")->assertOk()->streamedContent())->toBe('approved-photo');

    $store->update(['listing_status' => StoreListingStatus::Inactive]);
    $this->withToken($token)->get("/api/v1/stores/{$store->id}/photo")->assertNotFound();
});
