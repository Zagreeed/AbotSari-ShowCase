<?php

use App\Actions\StoreApplication\UploadStoreDocument;
use App\Enums\BookingType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Models\AuditLog;
use App\Models\Store;
use App\Models\User;
use App\Services\StoreEligibilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function storefrontShopper(): string
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return bookingActor($user);
}

function uploadStorePhoto(string $token, string $key, ?UploadedFile $photo = null)
{
    app('auth')->forgetGuards();

    return test()->withToken($token)->withHeader('Idempotency-Key', $key)
        ->post('/api/v1/store-owner/store/photo', ['photo' => $photo ?? UploadedFile::fake()->image('front.jpg', 640, 480)], ['Accept' => 'application/json']);
}

it('replaces the storefront photo of an approved store and shows it to shoppers at once', function () {
    Storage::fake('local');
    $store = Store::factory()->create();
    $owner = bookingActor($store->owner->user);

    $this->withToken($owner)->getJson('/api/v1/store-owner/store')->assertOk()->assertJsonPath('data.has_photo', false);
    $this->withToken($owner)->get('/api/v1/store-owner/store/photo')->assertNotFound();

    uploadStorePhoto($owner, 'photo-1')->assertOk()->assertJsonPath('data.has_photo', true);
    // A replay with the same key is the same upload, not a second one.
    uploadStorePhoto($owner, 'photo-1')->assertOk();
    expect($store->documents()->where('document_type', DocumentType::StorePhoto)->count())->toBe(1)
        ->and($store->documents()->first()->review_status)->toBe(DocumentReviewStatus::Approved)
        ->and(AuditLog::where('action', 'store.photo.updated')->where('subject_id', $store->id)->count())->toBe(1);

    $this->withToken($owner)->get('/api/v1/store-owner/store/photo')->assertOk();
    $this->withToken(storefrontShopper())->getJson("/api/v1/stores/{$store->id}")->assertOk()->assertJsonPath('data.has_photo', true);
    $this->withToken(storefrontShopper())->get("/api/v1/stores/{$store->id}/photo")->assertOk();

    uploadStorePhoto($owner, 'photo-2')->assertOk();
    expect($store->documents()->where('document_type', DocumentType::StorePhoto)->count())->toBe(1)
        ->and($store->documents()->withTrashed()->where('document_type', DocumentType::StorePhoto)->count())->toBe(2);
});

it('shows the owner their photo before the store is open to shoppers', function () {
    Storage::fake('local');
    $store = Store::factory()->unsetup()->create();
    $owner = bookingActor($store->owner->user);

    uploadStorePhoto($owner, 'unsetup-photo')->assertOk();
    $this->withToken($owner)->get('/api/v1/store-owner/store/photo')->assertOk();
    $this->withToken(storefrontShopper())->get("/api/v1/stores/{$store->id}/photo")->assertNotFound();
});

it('validates the storefront photo upload', function (Closure $photo, ?string $key, string $field) {
    Storage::fake('local');
    $store = Store::factory()->create();
    $request = $this->withToken(bookingActor($store->owner->user));
    if ($key) {
        $request = $request->withHeader('Idempotency-Key', $key);
    }

    $request->post('/api/v1/store-owner/store/photo', ['photo' => $photo()], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors($field);
    expect($store->documents()->count())->toBe(0);
})->with([
    'not an image' => [fn () => UploadedFile::fake()->create('menu.pdf', 20, 'application/pdf'), 'bad-type', 'photo'],
    'over 5 MB' => [fn () => UploadedFile::fake()->image('big.jpg')->size(5121), 'too-big', 'photo'],
    'no idempotency key' => [fn () => UploadedFile::fake()->image('front.jpg'), null, 'Idempotency-Key'],
]);

it('keeps the storefront photo to the store owner who owns it', function () {
    Storage::fake('local');
    $mine = Store::factory()->create();
    $theirs = Store::factory()->create();

    uploadStorePhoto(bookingActor($theirs->owner->user), 'theirs')->assertOk();
    expect($mine->documents()->count())->toBe(0)->and($theirs->documents()->count())->toBe(1);

    uploadStorePhoto(storefrontShopper(), 'shopper')->assertForbidden();

    $pending = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview]);
    uploadStorePhoto(bookingActor($pending->owner->user), 'pending')->assertNotFound();
    expect($pending->documents()->count())->toBe(0);
});

it('bounds the store description and refuses a shopper', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))->patchJson('/api/v1/store-owner/store', ['description' => str_repeat('a', 2001)])
        ->assertUnprocessable()->assertJsonValidationErrors('description');
    $this->withToken(storefrontShopper())->patchJson('/api/v1/store-owner/store', ['description' => 'Mine now'])
        ->assertForbidden();
    expect($store->fresh()->description)->not->toBe('Mine now');
});

it('lists the booking types each store can take from its payment setup', function () {
    $cashOnly = Store::factory()->create();
    $wallet = Store::factory()->create();
    $wallet->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567']);
    $deferred = Store::factory()->create();
    $deferred->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => 500]);
    $token = storefrontShopper();

    $this->withToken($token)->getJson("/api/v1/stores/{$cashOnly->id}")->assertOk()->assertJsonPath('data.booking_types', ['walk_in']);
    $this->withToken($token)->getJson("/api/v1/stores/{$wallet->id}")->assertOk()->assertJsonPath('data.booking_types', ['walk_in', 'pre_scheduled', 'on_demand']);
    $this->withToken($token)->getJson("/api/v1/stores/{$deferred->id}")->assertOk()->assertJsonPath('data.booking_types', ['walk_in', 'on_demand']);
    // A zero Deferred COD limit fits no COD parcel, so a cash-only store can't take On-Demand on it.
    $deferred->settings()->update(['max_deferred_cod_amount' => 0]);
    $this->withToken($token)->getJson("/api/v1/stores/{$deferred->id}")->assertOk()->assertJsonPath('data.booking_types', ['walk_in']);

    // The list agrees with the eligibility rules it summarises.
    $eligibility = app(StoreEligibilityService::class);
    foreach ([$cashOnly, $wallet] as $store) {
        $store = $store->fresh();
        foreach (BookingType::cases() as $type) {
            $served = $store->paymentMethods->where('is_enabled', true)
                ->contains(fn ($method): bool => $eligibility->evaluate($store, $method->method, $type)->isBookable);
            expect(in_array($type->value, $eligibility->bookingTypes($store), true))->toBe($served);
        }
    }
});

it('reports why an owner\'s store is paused or not yet open', function () {
    $paused = Store::factory()->create();
    $paused->creditLedgerEntries()->delete();
    $this->withToken(bookingActor($paused->owner->user))->getJson('/api/v1/store-owner/store/availability')->assertOk()
        ->assertJsonPath('data.is_bookable', false)
        ->assertJsonPath('data.available_credits', 0)
        ->assertJsonPath('data.unavailable_reasons', ['parcel_credits_exhausted']);

    $unsetup = Store::factory()->unsetup()->create();
    $this->withToken(bookingActor($unsetup->owner->user))->getJson('/api/v1/store-owner/store/availability')->assertOk()
        ->assertJsonPath('data.is_bookable', false)
        ->assertJsonPath('data.unavailable_reasons', ['setup_incomplete']);
    $this->withToken(bookingActor($unsetup->owner->user))->getJson('/api/v1/store-owner/store/settings')->assertOk()
        ->assertJsonPath('data.setup_completed_at', null);

    $open = Store::factory()->create();
    $this->withToken(bookingActor($open->owner->user))->getJson('/api/v1/store-owner/access-status')->assertOk()
        ->assertJsonPath('data.is_eligible', true)
        ->assertJsonPath('data.available_credits', 10);
});

it('refuses the same upload key with a different photo', function () {
    Storage::fake('local');
    $store = Store::factory()->create();
    $owner = bookingActor($store->owner->user);

    uploadStorePhoto($owner, 'photo-key', UploadedFile::fake()->image('first.jpg', 640, 480))->assertOk();
    uploadStorePhoto($owner, 'photo-key', UploadedFile::fake()->image('second.jpg', 320, 240))
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');
    expect($store->documents()->count())->toBe(1);
});

it('keeps the owner photo read to the store owner', function () {
    Storage::fake('local');
    $store = Store::factory()->create();
    uploadStorePhoto(bookingActor($store->owner->user), 'owner-photo')->assertOk();

    app('auth')->forgetGuards();
    $this->withToken(storefrontShopper())->get('/api/v1/store-owner/store/photo', ['Accept' => 'application/json'])->assertForbidden();
    app('auth')->forgetGuards();
    $this->withHeaders(['Authorization' => ''])->getJson('/api/v1/store-owner/store/photo')->assertUnauthorized();
});

it('never lets live mode approve anything but an approved store\'s photo', function () {
    Storage::fake('local');
    $pending = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview]);
    $approved = Store::factory()->create();
    $action = app(UploadStoreDocument::class);

    expect(fn () => $action->handle($approved, $approved->owner->user, DocumentType::GovernmentId, UploadedFile::fake()->image('id.jpg'), null, 'live-id', live: true))
        ->toThrow(LogicException::class)
        ->and(fn () => $action->handle($pending, $pending->owner->user, DocumentType::StorePhoto, UploadedFile::fake()->image('p.jpg'), null, 'live-pending', live: true))
        ->toThrow(LogicException::class);
    expect($approved->documents()->count() + $pending->documents()->count())->toBe(0);
});
