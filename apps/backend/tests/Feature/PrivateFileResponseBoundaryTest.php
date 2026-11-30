<?php

use App\Contracts\PrivateFileStore;
use App\Exceptions\PrivateFileOperationException;
use App\Models\PrivateFile;
use App\Models\StoreDocument;
use App\Models\User;
use App\Support\StoredPrivateFile;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function readablePrivateFileProvider(string $bytes = 'authorized bytes'): PrivateFileStore
{
    return new class($bytes) implements PrivateFileStore
    {
        public int $readCalls = 0;

        public ?PrivateFileOperationException $failure = null;

        public function __construct(private string $bytes) {}

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            return new StoredPrivateFile('local', 'unused', $metadata);
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            $this->readCalls++;
            if ($this->failure) {
                throw $this->failure;
            }
            $stream = fopen('php://temp', 'w+b');
            fwrite($stream, $this->bytes);
            rewind($stream);

            return $stream;
        }

        public function delete(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readiness(?string $driver = null): array
        {
            return ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'test'];
        }

        public function supports(string $driver): bool
        {
            return true;
        }
    };
}

it('authorizes and scopes a store document before one provider read and preserves stream headers', function () {
    $provider = readablePrivateFileProvider();
    app()->instance(PrivateFileStore::class, $provider);
    $owner = User::factory()->storeOwner()->create();
    $profile = $owner->storeOwnerProfile()->create();
    $store = $profile->stores()->create([
        'name' => 'Private Store', 'address' => 'Address', 'barangay' => 'Barangay', 'city' => 'City',
        'latitude' => 14.6, 'longitude' => 121.0,
    ]);
    $file = PrivateFile::factory()->create([
        'uploaded_by_user_id' => $owner->id,
        'disk' => 'cloudinary',
        'path' => 'abotsari/offline/document',
        'original_name' => 'permit.pdf',
        'mime_type' => 'application/pdf',
        'metadata' => ['asset_id' => 'asset'],
    ]);
    $document = StoreDocument::query()->create([
        'store_id' => $store->id,
        'private_file_id' => $file->id,
        'document_type' => 'business_permit',
        'review_status' => 'pending',
    ]);

    $response = $this->withToken(bookingActor($owner))->get('/api/v1/store-owner/store-application/documents/'.$document->id);
    $response->assertOk()
        ->assertHeader('Content-Type', 'application/pdf')
        ->assertHeader('Content-Disposition', 'inline; filename=permit.pdf');
    expect($response->headers->get('Cache-Control'))->toContain('private', 'no-store')
        ->and($response->streamedContent())->toBe('authorized bytes')
        ->and($provider->readCalls)->toBe(1);

    $unrelated = User::factory()->storeOwner()->create();
    $unrelated->storeOwnerProfile()->create();
    $this->withToken(bookingActor($unrelated))->getJson('/api/v1/store-owner/store-application/documents/'.$document->id)->assertNotFound();
    expect($provider->readCalls)->toBe(1);
});

it('maps missing objects to 404 and unavailable reads to a generic redacted 503', function () {
    $provider = readablePrivateFileProvider();
    app()->instance(PrivateFileStore::class, $provider);
    $owner = User::factory()->storeOwner()->create();
    $profile = $owner->storeOwnerProfile()->create();
    $store = $profile->stores()->create([
        'name' => 'Private Store', 'address' => 'Address', 'barangay' => 'Barangay', 'city' => 'City',
        'latitude' => 14.6, 'longitude' => 121.0,
    ]);
    $file = PrivateFile::factory()->create(['disk' => 'cloudinary', 'metadata' => ['asset_id' => 'asset']]);
    $document = StoreDocument::query()->create([
        'store_id' => $store->id,
        'private_file_id' => $file->id,
        'document_type' => 'business_permit',
        'review_status' => 'pending',
    ]);
    $token = bookingActor($owner);

    $provider->failure = new PrivateFileOperationException('provider_object_missing', false);
    $this->withToken($token)->getJson('/api/v1/store-owner/store-application/documents/'.$document->id)->assertNotFound();

    $provider->failure = new PrivateFileOperationException('provider_secret_body_must_not_leak', true);
    $this->withToken($token)->getJson('/api/v1/store-owner/store-application/documents/'.$document->id)
        ->assertStatus(503)
        ->assertExactJson(['message' => 'The private file service is temporarily unavailable.'])
        ->assertDontSee('provider_secret_body_must_not_leak');
});
