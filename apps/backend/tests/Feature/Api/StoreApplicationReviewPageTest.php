<?php

use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\StoreDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/** A submitted application with all four documents on file; returns the store and its document ids. */
function pendingApplication(array $attributes = [], ?string $idExpiresOn = null): array
{
    $store = Store::factory()->create($attributes + [
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
        'reviewed_at' => null,
    ]);
    $store->documents()->delete();
    $ids = [];
    foreach (DocumentType::cases() as $type) {
        $path = "store-documents/{$store->id}/{$type->value}.jpg";
        Storage::disk('local')->put($path, 'private');
        $file = PrivateFile::create([
            'uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => $path,
            'original_name' => "{$type->value}.jpg", 'mime_type' => 'image/jpeg', 'size_bytes' => 7,
        ]);
        $ids[] = StoreDocument::create([
            'store_id' => $store->id, 'private_file_id' => $file->id, 'document_type' => $type,
            'review_status' => DocumentReviewStatus::Pending,
            'expires_on' => $type === DocumentType::GovernmentId && $idExpiresOn ? $idExpiresOn : now()->addYear()->toDateString(),
        ])->id;
    }

    return [$store, $ids];
}

beforeEach(fn () => Storage::fake('local'));

it('answers with typed documents, history with actors, reviewer, hours and parcel space', function () {
    $administrator = administrator(['first_name' => 'Jun', 'last_name' => 'Abella']);
    [$store, $ids] = pendingApplication();
    $store->operatingHours()->create(['weekday' => 1, 'is_closed' => false, 'opens_at' => '07:00:00', 'closes_at' => '21:00:00']);
    $token = adminToken($administrator);

    $this->withToken($token)->getJson("/api/v1/admin/store-applications/{$store->id}")
        ->assertOk()
        ->assertJsonPath('data.documents.0.document_type', 'business_permit')
        ->assertJsonPath('data.parcel_capacity', 5)
        ->assertJsonPath('data.hours.0.weekday', 1)
        ->assertJsonPath('data.owner.mobile_number', $store->owner->user->mobile_number)
        ->assertJsonPath('data.reviewer', null)
        ->assertJsonPath('data.review_reason', null);

    $this->withToken($token)->withHeader('Idempotency-Key', 'changes-1')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/request-changes", ['reason' => 'Retake the permit.', 'document_ids' => [$ids[0]]])
        ->assertOk()
        ->assertJsonPath('data.status', 'changes_requested')
        ->assertJsonPath('data.reviewer.name', 'Jun Abella')
        ->assertJsonPath('data.history.0.type', 'application')
        ->assertJsonPath('data.history.0.to', 'changes_requested')
        ->assertJsonPath('data.history.0.actor.name', 'Jun Abella')
        ->assertJsonPath('data.documents.0.review_status', 'rejected');
});

it('filters by several statuses and a city, and sorts oldest, newest and by decision', function () {
    $token = adminToken(administrator());
    [$old] = pendingApplication(['city' => 'Cebu City', 'submitted_at' => now()->subDays(3)]);
    [$new] = pendingApplication(['city' => 'Mandaue City', 'submitted_at' => now()->subHour()]);
    $approved = Store::factory()->create(['city' => 'Cebu City', 'reviewed_at' => now()->subDay()]);
    $rejected = Store::factory()->create(['city' => 'Cebu City', 'application_status' => StoreApplicationStatus::Rejected, 'reviewed_at' => now()]);
    Store::factory()->create(['application_status' => StoreApplicationStatus::Draft, 'city' => 'Draftville', 'submitted_at' => null]);

    $ids = fn ($response) => collect($response->json('data'))->pluck('id')->all();

    expect($ids($this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review&sort=oldest')->assertOk()))->toBe([$old->id, $new->id])
        ->and($ids($this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review&sort=newest')))->toBe([$new->id, $old->id])
        ->and($ids($this->withToken($token)->getJson('/api/v1/admin/store-applications?status=approved,rejected&sort=reviewed')))->toBe([$rejected->id, $approved->id])
        ->and($ids($this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review&city=Mandaue%20City')))->toBe([$new->id]);

    $this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review')
        ->assertJsonCount(4, 'data.0.documents');
    $this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review,nonsense')
        ->assertUnprocessable()->assertJsonValidationErrors('status');
    $this->withToken($token)->getJson('/api/v1/admin/store-applications?sort=name')
        ->assertUnprocessable()->assertJsonValidationErrors('sort');

    $this->withToken($token)->getJson('/api/v1/admin/store-applications/cities')
        ->assertOk()->assertExactJson(['data' => ['Cebu City', 'Mandaue City']]);
});

it('splits first-round applications from sent-back ones, resubmitted ones first', function () {
    $token = adminToken(administrator());
    $sentBack = fn (Store $store) => $store->statusHistories()->create([
        'actor_user_id' => $store->owner->user_id, 'status_type' => 'application',
        'from_status' => 'pending_review', 'to_status' => 'changes_requested', 'occurred_at' => now()->subDays(2),
    ]);
    [$first] = pendingApplication(['name' => 'First Store', 'submitted_at' => now()->subDays(5)]);
    $withOwner = Store::factory()->create(['application_status' => StoreApplicationStatus::ChangesRequested, 'submitted_at' => now()->subDays(4)]);
    $sentBack($withOwner);
    [$resubmitted] = pendingApplication(['name' => 'Resubmitted Store', 'submitted_at' => now()->subHour()]);
    $sentBack($resubmitted);

    $ids = fn (string $query) => collect($this->withToken($token)->getJson("/api/v1/admin/store-applications?{$query}")->assertOk()->json('data'))->pluck('id')->all();

    expect($ids('status=pending_review&round=first&sort=oldest'))->toBe([$first->id])
        ->and($ids('status=pending_review,changes_requested&round=sent_back&sort=oldest'))->toBe([$resubmitted->id, $withOwner->id]);

    $this->withToken($token)->getJson('/api/v1/admin/store-applications?round=second')
        ->assertUnprocessable()->assertJsonValidationErrors('round');

    $response = $this->withToken($token)->get('/api/v1/admin/store-applications/export?status=pending_review&round=first')->assertOk();
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $sheet = (string) $zip->getFromName('xl/worksheets/sheet1.xml');
    $zip->close();
    expect($sheet)->toContain('First Store')->not->toContain('Resubmitted Store');
});

it('exports the filtered applications as a styled Excel sheet with owner text never a formula', function () {
    $token = adminToken(administrator());
    pendingApplication(['name' => '=HYPERLINK("http://evil")', 'city' => 'Cebu City']);
    pendingApplication(['name' => 'Mandaue Store', 'city' => 'Mandaue City']);

    $response = $this->withToken($token)->get('/api/v1/admin/store-applications/export?status=pending_review&city=Cebu%20City')
        ->assertOk()->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $sheet = (string) $zip->getFromName('xl/worksheets/sheet1.xml');
    $zip->close();

    expect($sheet)->toContain('AbotSari store applications: Waiting review, Cebu City')
        ->toContain('<t>Store</t>')->toContain('<t>Reviewed by</t>')
        ->toContain('<t>Waiting review</t>')
        // Written as an inline string, so Excel shows it and never runs it.
        ->toContain('<is><t>=HYPERLINK(&quot;http://evil&quot;)</t></is>')
        ->not->toContain('<f>')
        ->not->toContain('Mandaue Store')
        ->toContain('<autoFilter ref="A4:M5"')
        ->and($response->headers->get('content-disposition'))->toMatch('/store-applications-\d{4}-\d{2}-\d{2}\.xlsx/');
});

it('rejects over HTTP and refuses a second decision with an invalid transition', function () {
    $token = adminToken(administrator());
    [$store, $ids] = pendingApplication();

    $this->withToken($token)->withHeader('Idempotency-Key', 'reject-1')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/reject", ['reason' => 'Fake'])
        ->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->withToken($token)->withHeader('Idempotency-Key', 'reject-2')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/reject", ['reason' => 'Not a real store.'])
        ->assertOk()->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.review_reason', 'Not a real store.');

    $this->withToken($token)->withHeader('Idempotency-Key', 'approve-after-reject')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $ids])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'STORE_APPLICATION_INVALID_TRANSITION');
});

it('refuses to approve with an expired document and rolls the document approvals back', function () {
    $token = adminToken(administrator());
    [$store, $ids] = pendingApplication(idExpiresOn: now()->subDay()->toDateString());

    $this->withToken($token)->withHeader('Idempotency-Key', 'approve-expired')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $ids])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'STORE_APPLICATION_NOT_APPROVABLE');

    expect($store->fresh()->application_status)->toBe(StoreApplicationStatus::PendingReview)
        ->and($store->documents()->where('review_status', DocumentReviewStatus::Approved)->count())->toBe(0);
});

it('replays the same approval once and refuses the same key with a different body', function () {
    $token = adminToken(administrator());
    [$store, $ids] = pendingApplication();
    [$other, $otherIds] = pendingApplication();

    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'approve-once')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $ids])->assertOk();
    $this->withToken($token)->withHeader('Idempotency-Key', 'approve-once')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/approve", ['document_ids' => $ids])
        ->assertOk()->assertJsonPath('data.reviewed_at', $first->json('data.reviewed_at'));
    expect($store->statusHistories()->where('to_status', 'approved')->count())->toBe(1);

    $this->withToken($token)->withHeader('Idempotency-Key', 'approve-once')
        ->postJson("/api/v1/admin/store-applications/{$other->id}/approve", ['document_ids' => $otherIds])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');
});

it('keeps the cities list and the export behind the administrator gate', function () {
    $owner = User::factory()->storeOwner()->create();

    $paths = ['/api/v1/admin/store-applications/cities', '/api/v1/admin/store-applications/export'];
    foreach ($paths as $path) {
        $this->getJson($path)->assertUnauthorized();
    }
    foreach ($paths as $path) {
        $this->withToken(bookingActor($owner))->getJson($path)->assertForbidden();
    }
});

it('streams a small JPEG preview of a document image, and the original when it is not decodable', function () {
    $token = adminToken(administrator());
    [$store, $ids] = pendingApplication();
    $image = imagecreatetruecolor(1200, 800);
    ob_start();
    imagepng($image);
    $png = (string) ob_get_clean();
    $photo = StoreDocument::findOrFail($ids[3])->file;
    Storage::disk('local')->put($photo->path, $png);

    $thumb = $this->withToken($token)->get("/api/v1/admin/store-applications/{$store->id}/documents/{$ids[3]}?size=thumb")
        ->assertOk()->assertHeader('content-type', 'image/jpeg')->assertHeader('cache-control', 'no-store, private');
    expect(getimagesizefromstring($thumb->streamedContent())[0])->toBe(320);

    $original = $this->withToken($token)->get("/api/v1/admin/store-applications/{$store->id}/documents/{$ids[0]}?size=thumb")
        ->assertOk();
    expect($original->streamedContent())->toBe('private');
    $this->withToken($token)->getJson("/api/v1/admin/store-applications/{$store->id}/documents/{$ids[0]}?size=huge")
        ->assertUnprocessable()->assertJsonValidationErrors('size');
});
