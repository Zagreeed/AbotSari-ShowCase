<?php

use App\Contracts\PrivateFileStore;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\IdempotencyStatus;
use App\Enums\OutboxStatus;
use App\Models\IdempotencyKey;
use App\Models\OutboxEvent;
use App\Models\PrivateFile;
use App\Models\StoreDocument;
use App\Models\User;
use App\Support\StoredPrivateFile;
use Illuminate\Contracts\Database\ConcurrencyErrorDetector;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

trait RefreshDatabaseWithoutTransactions
{
    use RefreshDatabase;

    public function refreshDatabase(): void
    {
        RefreshDatabaseState::$migrated = false;
        $this->refreshTestDatabase();
    }

    protected function connectionsToTransact(): array
    {
        return [];
    }
}

uses(RefreshDatabaseWithoutTransactions::class);

afterEach(function (): void {
    RefreshDatabaseState::$migrated = false;
});

it('replays a completed upload before provider staging', function () {
    $provider = new class implements PrivateFileStore
    {
        public int $storeCalls = 0;

        public bool $rejectStores = false;

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            $this->storeCalls++;

            if ($this->rejectStores) {
                throw new RuntimeException('Provider staging must not run for a completed replay.');
            }

            return new StoredPrivateFile('local', 'staged/completed-replay.jpg', $metadata);
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            return false;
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
            return $driver === 'local';
        }
    };
    app()->instance(PrivateFileStore::class, $provider);
    $owner = User::factory()->storeOwner()->create();
    $owner->storeOwnerProfile()->create();
    $token = bookingActor($owner);
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-completed-replay')
        ->postJson('/api/v1/store-owner/store-application', [
            'name' => 'Replay Store',
            'address' => '12 Mabini Street',
            'barangay' => 'San Roque',
            'city' => 'Quezon City',
            'latitude' => 14.6507,
            'longitude' => 121.1029,
        ])->assertCreated();

    $sourceUpload = UploadedFile::fake()->image('permit.jpg', 640, 480);
    $bytes = file_get_contents($sourceUpload->getRealPath());
    $upload = fn (): UploadedFile => UploadedFile::fake()->createWithContent('permit.jpg', $bytes);

    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'completed-upload')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => $upload(),
    ], ['Accept' => 'application/json'])->assertOk();

    $provider->rejectStores = true;

    $this->withToken($token)->withHeader('Idempotency-Key', 'completed-upload')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => $upload(),
    ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.documents.0.id', $first->json('data.documents.0.id'));

    expect($provider->storeCalls)->toBe(1)
        ->and(PrivateFile::query()->count())->toBe(1);
});

it('stages a retried upload once outside the transaction without duplicate references', function () {
    $provider = new class implements PrivateFileStore
    {
        public int $storeCalls = 0;

        public int $deleteCalls = 0;

        /** @var list<int> */
        public array $transactionLevels = [];

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            $this->storeCalls++;
            $this->transactionLevels[] = DB::transactionLevel();

            return new StoredPrivateFile('local', 'staged/retry-proof.jpg', $metadata);
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            return false;
        }

        public function delete(string $driver, string $path, array $metadata = []): bool
        {
            $this->deleteCalls++;

            return true;
        }

        public function readiness(?string $driver = null): array
        {
            return ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'test'];
        }

        public function supports(string $driver): bool
        {
            return $driver === 'local';
        }
    };
    app()->instance(PrivateFileStore::class, $provider);
    $owner = User::factory()->storeOwner()->create();
    $owner->storeOwnerProfile()->create();
    $token = bookingActor($owner);
    $this->withToken($token)->withHeader('Idempotency-Key', 'create-for-upload-retry')
        ->postJson('/api/v1/store-owner/store-application', [
            'name' => 'Retry Store',
            'address' => '12 Mabini Street',
            'barangay' => 'San Roque',
            'city' => 'Quezon City',
            'latitude' => 14.6507,
            'longitude' => 121.1029,
        ])->assertCreated();

    $attempts = 0;
    PrivateFile::creating(function () use (&$attempts): void {
        $attempts++;
        if ($attempts === 1) {
            throw new RuntimeException('Simulated retryable upload transaction failure.');
        }
    });
    app()->instance(ConcurrencyErrorDetector::class, new class implements ConcurrencyErrorDetector
    {
        public function causedByConcurrencyError(Throwable $exception): bool
        {
            return $exception->getMessage() === 'Simulated retryable upload transaction failure.';
        }
    });

    $this->withToken($token)->withHeader('Idempotency-Key', 'retry-upload')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->image('retry.jpg', 640, 480),
    ], ['Accept' => 'application/json'])->assertOk();

    expect($attempts)->toBe(2)
        ->and($provider->storeCalls)->toBe(1)
        ->and($provider->transactionLevels)->toBe([0])
        ->and($provider->deleteCalls)->toBe(0)
        ->and(PrivateFile::query()->count())->toBe(1);
});

it('compensates a staged upload when completion races after preflight', function () {
    $owner = User::factory()->storeOwner()->create();
    $profile = $owner->storeOwnerProfile()->create();
    $store = $profile->stores()->create([
        'name' => 'Racing Store',
        'address' => '12 Mabini Street',
        'barangay' => 'San Roque',
        'city' => 'Quezon City',
        'latitude' => 14.6507,
        'longitude' => 121.1029,
    ]);
    $existingFile = PrivateFile::query()->create([
        'uploaded_by_user_id' => $owner->id,
        'disk' => 'local',
        'path' => 'existing/business-permit.jpg',
        'original_name' => 'permit.jpg',
        'mime_type' => 'image/jpeg',
        'size_bytes' => 1,
        'checksum_sha256' => str_repeat('a', 64),
        'metadata' => [],
    ]);
    $existingDocument = StoreDocument::query()->create([
        'store_id' => $store->id,
        'private_file_id' => $existingFile->id,
        'document_type' => DocumentType::BusinessPermit,
        'review_status' => DocumentReviewStatus::Pending,
    ]);
    $sourceUpload = UploadedFile::fake()->image('race.jpg', 640, 480);
    $bytes = file_get_contents($sourceUpload->getRealPath());
    $payload = [
        'checksum' => hash('sha256', $bytes),
        'document_type' => DocumentType::BusinessPermit->value,
        'expires_on' => null,
        'store_id' => $store->id,
    ];
    ksort($payload);
    $requestHash = hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

    $provider = new class($owner, $existingDocument, $requestHash) implements PrivateFileStore
    {
        public int $storeCalls = 0;

        public int $deleteCalls = 0;

        public function __construct(
            private readonly User $owner,
            private readonly StoreDocument $document,
            private readonly string $requestHash,
        ) {}

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            $this->storeCalls++;
            IdempotencyKey::query()->create([
                'user_id' => $this->owner->id,
                'scope' => 'store-application.document.upload',
                'key' => 'racing-upload',
                'request_hash' => $this->requestHash,
                'status' => IdempotencyStatus::Completed,
                'response_code' => 200,
                'response_body' => json_encode(['model' => StoreDocument::class, 'id' => $this->document->id], JSON_THROW_ON_ERROR),
                'expires_at' => now()->addDay(),
            ]);

            return new StoredPrivateFile('local', 'staged/racing-upload.jpg', $metadata);
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            return false;
        }

        public function delete(string $driver, string $path, array $metadata = []): bool
        {
            $this->deleteCalls++;

            return false;
        }

        public function readiness(?string $driver = null): array
        {
            return ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'test'];
        }

        public function supports(string $driver): bool
        {
            return $driver === 'local';
        }
    };
    app()->instance(PrivateFileStore::class, $provider);
    $token = bookingActor($owner);

    $this->withToken($token)->withHeader('Idempotency-Key', 'racing-upload')->post('/api/v1/store-owner/store-application/documents', [
        'document_type' => 'business_permit',
        'document' => UploadedFile::fake()->createWithContent('race.jpg', $bytes),
    ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.documents.0.id', $existingDocument->id);

    expect($provider->storeCalls)->toBe(1)
        ->and($provider->deleteCalls)->toBe(1)
        ->and(PrivateFile::query()->count())->toBe(1)
        ->and(StoreDocument::query()->count())->toBe(1)
        ->and(OutboxEvent::query()->where('event_type', 'private_file.delete')->count())->toBe(1)
        ->and(OutboxEvent::query()->where('event_type', 'private_file.delete')->first()->status)->toBe(OutboxStatus::Failed);
});

it('rejects the eleventh per-user and thirty-first per-IP private-file uploads before provider staging', function () {
    $provider = new class implements PrivateFileStore
    {
        public int $storeCalls = 0;

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            $this->storeCalls++;

            return new StoredPrivateFile('local', 'limited/'.$this->storeCalls.'.jpg', $metadata);
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return true;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            return false;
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
            return $driver === 'local';
        }
    };
    app()->instance(PrivateFileStore::class, $provider);
    $owner = User::factory()->storeOwner()->create();
    $profile = $owner->storeOwnerProfile()->create();
    $profile->stores()->create([
        'name' => 'Limited Store', 'address' => '12 Mabini Street', 'barangay' => 'San Roque', 'city' => 'Quezon City',
        'latitude' => 14.6507, 'longitude' => 121.1029,
    ]);
    $token = bookingActor($owner);

    foreach (range(1, 10) as $attempt) {
        $this->withToken($token)->withHeader('Idempotency-Key', 'limited-'.$attempt)
            ->post('/api/v1/store-owner/store-application/documents', [
                'document_type' => 'business_permit',
                'document' => UploadedFile::fake()->image('permit-'.$attempt.'.jpg', 640, 480),
            ], ['Accept' => 'application/json'])
            ->assertOk();
    }

    $this->withToken($token)->withHeader('Idempotency-Key', 'limited-11')
        ->post('/api/v1/store-owner/store-application/documents', [
            'document_type' => 'business_permit',
            'document' => UploadedFile::fake()->image('permit-11.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertTooManyRequests();

    foreach (range(2, 3) as $ownerNumber) {
        $nextOwner = User::factory()->storeOwner()->create();
        $nextProfile = $nextOwner->storeOwnerProfile()->create();
        $nextProfile->stores()->create([
            'name' => 'Limited Store '.$ownerNumber, 'address' => '12 Mabini Street', 'barangay' => 'San Roque', 'city' => 'Quezon City',
            'latitude' => 14.6507, 'longitude' => 121.1029,
        ]);
        $nextToken = bookingActor($nextOwner);
        foreach (range(1, 10) as $attempt) {
            $this->withToken($nextToken)->withHeader('Idempotency-Key', 'limited-'.$ownerNumber.'-'.$attempt)
                ->post('/api/v1/store-owner/store-application/documents', [
                    'document_type' => 'business_permit',
                    'document' => UploadedFile::fake()->image('permit-'.$ownerNumber.'-'.$attempt.'.jpg', 640, 480),
                ], ['Accept' => 'application/json'])
                ->assertOk();
        }
    }
    $finalOwner = User::factory()->storeOwner()->create();
    $finalProfile = $finalOwner->storeOwnerProfile()->create();
    $finalProfile->stores()->create([
        'name' => 'Final Limited Store', 'address' => '12 Mabini Street', 'barangay' => 'San Roque', 'city' => 'Quezon City',
        'latitude' => 14.6507, 'longitude' => 121.1029,
    ]);
    $this->withToken(bookingActor($finalOwner))->withHeader('Idempotency-Key', 'limited-ip-31')
        ->post('/api/v1/store-owner/store-application/documents', [
            'document_type' => 'business_permit',
            'document' => UploadedFile::fake()->image('permit-ip-31.jpg', 640, 480),
        ], ['Accept' => 'application/json'])
        ->assertTooManyRequests();

    expect($provider->storeCalls)->toBe(30);
});
