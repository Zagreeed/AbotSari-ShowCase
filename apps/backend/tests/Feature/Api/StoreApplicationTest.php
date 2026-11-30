<?php

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Enums\OutboxStatus;
use App\Enums\StoreApplicationStatus;
use App\Models\AuditLog;
use App\Models\OutboxEvent;
use App\Models\PricingPolicy;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

function applicationPayload(): array
{
    return [
        'name' => '  Tindahan ni Aling Nena  ',
        'address' => '  12 Mabini Street  ',
        'barangay' => '  San Roque  ',
        'city' => '  Quezon City  ',
        'latitude' => 14.6507,
        'longitude' => 121.1029,
        'description' => '  Neighborhood parcel pickup.  ',
    ];
}

function ownerWithToken(): array
{
    $owner = User::factory()->storeOwner()->create();
    $owner->storeOwnerProfile()->create();

    return [$owner, bookingActor($owner)];
}

it('creates one owner application with defaults, evidence, and safe output', function () {
    [$owner, $token] = ownerWithToken();

    $created = $this->withToken($token)->withHeader('Idempotency-Key', 'application-create')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())
        ->assertCreated()
        ->assertJsonPath('data.name', 'Tindahan ni Aling Nena')
        ->assertJsonPath('data.status', 'draft')
        ->assertJsonCount(4, 'data.required_document_types')
        ->assertJsonCount(4, 'data.missing_document_types');

    $store = Store::query()->findOrFail($created->json('data.id'));
    expect($store->settings)->not->toBeNull()
        ->and($store->paymentMethods()->where('method', 'cash')->where('is_enabled', true)->exists())->toBeTrue()
        ->and($store->statusHistories()->where('to_status', 'draft')->exists())->toBeTrue()
        ->and(AuditLog::where('action', 'store_application.created')->exists())->toBeTrue();

    $this->withToken($token)->withHeader('Idempotency-Key', 'application-create')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())
        ->assertCreated()->assertJsonPath('data.id', $store->id);

    $this->withToken($token)->withHeader('Idempotency-Key', 'second-application')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'STORE_APPLICATION_EXISTS');
    expect($owner->storeOwnerProfile->stores()->count())->toBe(1);
});

it('enforces owner role, idempotency, validation, and editable states', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'shopper-denied')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertForbidden();

    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', '')->postJson('/api/v1/store-owner/store-application', applicationPayload())
        ->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    $invalid = applicationPayload();
    $invalid['latitude'] = 91;
    $this->withToken($token)->withHeader('Idempotency-Key', 'invalid-coordinates')
        ->postJson('/api/v1/store-owner/store-application', $invalid)->assertUnprocessable()->assertJsonValidationErrors('latitude');

    $this->withToken($token)->withHeader('Idempotency-Key', 'valid-application')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();
    Store::query()->firstOrFail()->update(['application_status' => StoreApplicationStatus::PendingReview]);
    $this->withToken($token)->patchJson('/api/v1/store-owner/store-application', ['name' => 'Locked'])->assertForbidden();
});

it('privately uploads, replaces, and deletes required documents without exposing paths', function () {
    Storage::fake('local');
    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-documents')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();

    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'permit-v1')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->image('permit.jpg', 640, 480),
    ], ['Accept' => 'application/json'])->assertOk()->assertJsonCount(1, 'data.documents');

    $file = PrivateFile::query()->firstOrFail();
    $first->assertJsonMissing(['path' => $file->path])->assertJsonMissing(['disk' => 'local']);
    expect($file->metadata['metadata_stripped'])->toBeTrue();
    Storage::disk('local')->assertExists($file->path);

    Storage::disk('local')->delete($file->path);
    $this->withToken($token)->get("/api/v1/store-owner/store-application/documents/{$first->json('data.documents.0.id')}")
        ->assertNotFound();

    Storage::disk('local')->put($file->path, 'replacement fixture');

    $oldPath = $file->path;
    $replaced = $this->withToken($token)->withHeader('Idempotency-Key', 'permit-v2')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->image('permit-new.png', 800, 600),
    ], ['Accept' => 'application/json'])->assertOk()->assertJsonCount(1, 'data.documents');
    Storage::disk('local')->assertMissing($oldPath);

    $documentId = $replaced->json('data.documents.0.id');
    $newPath = PrivateFile::query()->whereNull('deleted_at')->firstOrFail()->path;
    $this->withToken($token)->deleteJson("/api/v1/store-owner/store-application/documents/{$documentId}")->assertNoContent();
    Storage::disk('local')->assertMissing($newPath);
});

it('requires all four active documents then submits and withdraws idempotently', function () {
    Storage::fake('local');
    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-submit-flow')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();

    $this->withToken($token)->withHeader('Idempotency-Key', 'incomplete-submit')
        ->postJson('/api/v1/store-owner/store-application/submit')->assertUnprocessable()
        ->assertJsonPath('errors.domain.0', 'STORE_APPLICATION_DOCUMENTS_INCOMPLETE');

    foreach (['business_permit', 'government_id', 'barangay_clearance'] as $type) {
        $this->withToken($token)->withHeader('Idempotency-Key', "upload-{$type}")->post('/api/v1/store-owner/store-application/documents', [
            'document_type' => $type,
            'document' => UploadedFile::fake()->image("{$type}.jpg", 640, 480),
        ], ['Accept' => 'application/json'])->assertOk();
    }
    $this->withToken($token)->withHeader('Idempotency-Key', 'upload-store-photo')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'store_photo',
        'document' => UploadedFile::fake()->image('store.webp', 640, 480),
    ], ['Accept' => 'application/json'])->assertOk()->assertJsonCount(0, 'data.missing_document_types');

    foreach (range(1, 2) as $_) {
        $this->withToken($token)->withHeader('Idempotency-Key', 'submit-complete')
            ->postJson('/api/v1/store-owner/store-application/submit')->assertOk()->assertJsonPath('data.status', 'pending_review');
    }
    expect(Store::query()->first()->statusHistories()->where('to_status', 'pending_review')->count())->toBe(1);

    foreach (range(1, 2) as $_) {
        $this->withToken($token)->withHeader('Idempotency-Key', 'withdraw-application')
            ->postJson('/api/v1/store-owner/store-application/withdraw')->assertOk()->assertJsonPath('data.status', 'draft')->assertJsonPath('data.submitted_at', null);
    }
    expect(Store::query()->first()->documents()->count())->toBe(4)
        ->and(Store::query()->first()->statusHistories()->where('to_status', 'draft')->count())->toBe(2)
        ->and(AuditLog::where('action', 'store_application.withdrawn')->count())->toBe(1);
});

it('reserves PDF store documents for a future addition', function () {
    Storage::fake('local');
    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-image-only-documents')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();

    $this->withToken($token)->withHeader('Idempotency-Key', 'reject-pdf-document')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->createWithContent('business-permit.pdf', '%PDF-1.4 test document'),
    ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('document');

    expect(PrivateFile::query()->count())->toBe(0)
        ->and(Storage::disk('local')->allFiles())->toBe([]);
});

it('protects administrator application routes with Sanctum', function () {
    $this->getJson('/api/v1/admin/store-applications')->assertUnauthorized();
});

it('cleans a newly written private document when its database transaction fails', function () {
    Storage::fake('local');
    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-rollback')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();

    PrivateFile::creating(function (): void {
        throw new RuntimeException('Forced private-file persistence failure.');
    });

    $this->withToken($token)->withHeader('Idempotency-Key', 'rollback-upload')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->image('rollback.jpg', 640, 480),
    ], ['Accept' => 'application/json'])->assertServerError();

    expect(Storage::disk('local')->allFiles())->toBe([])
        ->and(PrivateFile::query()->count())->toBe(0);
});

it('retains failed document cleanup in the outbox until deletion succeeds', function () {
    [$owner, $token] = ownerWithToken();
    $store = Store::factory()->create([
        'store_owner_profile_id' => $owner->storeOwnerProfile->id,
        'application_status' => StoreApplicationStatus::Draft,
    ]);
    $file = PrivateFile::create([
        'uploaded_by_user_id' => $owner->id,
        'disk' => 'local',
        'path' => 'store-applications/retry-delete.pdf',
        'original_name' => 'permit.pdf',
        'mime_type' => 'application/pdf',
        'size_bytes' => 100,
    ]);
    $document = $store->documents()->create([
        'private_file_id' => $file->id,
        'document_type' => 'business_permit',
    ]);
    $disk = Mockery::mock();
    $disk->shouldReceive('delete')->twice()->with($file->path)->andReturn(false, true);
    Storage::shouldReceive('disk')->twice()->with('local')->andReturn($disk);

    $this->withToken($token)->deleteJson("/api/v1/store-owner/store-application/documents/{$document->id}")->assertNoContent();

    $cleanup = OutboxEvent::query()->where('event_type', 'private_file.delete')->firstOrFail();
    expect($cleanup->status)->toBe(OutboxStatus::Failed)
        ->and($cleanup->attempts)->toBe(1)
        ->and($cleanup->payload['path'])->toBe($file->path);

    $cleanup->update(['available_at' => now()->subSecond()]);
    app(DispatchNotificationOutbox::class)->handle($cleanup->id);

    expect($cleanup->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and($cleanup->fresh()->attempts)->toBe(2);
});

it('tells the owner how many welcome credits approval grants under the policy in force', function () {
    [, $token] = ownerWithToken();
    PricingPolicy::factory()->create(['welcome_credits' => 7]);

    $this->withToken($token)->getJson('/api/v1/me')
        ->assertOk()->assertJsonPath('data.store_owner_profile.welcome_credits', 7);

    $this->withToken($token)->withHeader('Idempotency-Key', 'welcome-application')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())
        ->assertCreated()->assertJsonPath('data.welcome_credits', 7);
});

it('refuses a photo too large to decode with a clear rule, not a server error', function () {
    Storage::fake('local');
    [, $token] = ownerWithToken();
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-oversize-photo')
        ->postJson('/api/v1/store-owner/store-application', applicationPayload())->assertCreated();
    // A PNG whose header claims 7000 x 7000 (49 MP); the guard reads only the header.
    $ihdr = 'IHDR'.pack('NN', 7000, 7000)."\x08\x02\x00\x00\x00";
    $png = "\x89PNG\r\n\x1a\n".pack('N', 13).$ihdr.pack('N', crc32($ihdr)).pack('N', 0).'IEND'.pack('N', crc32('IEND'));

    $this->withToken($token)->withHeader('Idempotency-Key', 'oversize-photo')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->createWithContent('huge.png', $png),
    ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonPath('errors.domain.0', 'PRIVATE_IMAGE_TOO_LARGE');
});
