<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\CreditPlan;
use App\Models\Device;
use App\Models\Notification as NotificationModel;
use App\Models\OutboxEvent;
use App\Models\PaymentReference;
use App\Models\PrivateFile;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\StoreDocument;
use App\Models\User;
use App\Notifications\AdminLoginOtp;
use App\Services\Admin\AccountOversightService;
use App\Services\Admin\AdminActivityRecorder;
use App\Services\Admin\CreditPlanManagementService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('requires email OTP before issuing an eight hour administrator token', function () {
    Notification::fake();
    $administrator = administrator(['email' => 'admin@example.test']);

    $login = $this->postJson('/api/v1/admin/auth/login', [
        'email' => 'ADMIN@example.test',
    ])->assertAccepted()->assertJsonStructure(['data' => ['challenge_id', 'expires_at']]);

    // audit_logs.subject_id is an integer column: a UUID subject passes SQLite but 500s on MySQL.
    $issued = AuditLog::where('action', 'administrator.login_challenge_issued')->sole();
    expect($issued->subject_id)->toBe($administrator->id)
        ->and($issued->metadata['challenge_id'])->toBe($login->json('data.challenge_id'));

    $code = null;
    Notification::assertSentTo($administrator, AdminLoginOtp::class, function (AdminLoginOtp $notification) use (&$code): bool {
        $code = $notification->code;

        return $notification instanceof ShouldQueue;
    });

    $verified = $this->postJson('/api/v1/admin/auth/verify-otp', [
        'challenge_id' => $login->json('data.challenge_id'),
        'otp' => $code,
        'device_name' => 'admin-console',
    ])->assertOk()->assertJsonStructure(['data', 'token', 'expires_at']);

    expect(now()->diffInMinutes(now()->parse($verified->json('expires_at'))))->toBeBetween(479, 480);

    $token = $verified->json('token');
    $this->withToken($token)->getJson('/api/v1/admin/me')
        ->assertOk()->assertJsonPath('data.role', 'administrator');

    $this->withToken($token)->postJson('/api/v1/admin/auth/logout')->assertOk();
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/admin/me')->assertUnauthorized();

    $this->postJson('/api/v1/admin/auth/verify-otp', [
        'challenge_id' => $login->json('data.challenge_id'),
        'otp' => $code,
        'device_name' => 'replay',
    ])->assertUnprocessable();
});

it('caps administrator OTP attempts and blocks generic authentication bypasses', function () {
    Notification::fake();
    $administrator = administrator(['email' => 'secure-admin@example.test', 'password' => 'Password123']);
    $challengeResponse = $this->postJson('/api/v1/admin/auth/login', [
        'email' => $administrator->email,
    ])->assertAccepted();
    $challenge = $challengeResponse->json('data.challenge_id');

    foreach (range(1, 5) as $attempt) {
        $this->postJson('/api/v1/admin/auth/verify-otp', [
            'challenge_id' => $challenge,
            'otp' => '000000',
            'device_name' => 'browser',
        ])->assertUnprocessable();
    }
    $this->assertDatabaseHas('administrator_login_challenges', ['id' => $challenge, 'attempts' => 5]);

    $this->postJson('/api/v1/auth/login', [
        'email' => $administrator->email,
        'password' => 'Password123',
        'device_name' => 'bypass',
        'role' => 'store_owner',
    ])->assertUnauthorized();

    $this->postJson('/api/v1/auth/forgot-password', ['email' => $administrator->email])->assertAccepted();
    $this->assertDatabaseMissing('password_reset_tokens', ['email' => $administrator->email]);
});

it('performs password verification for unknown and administrator generic login attempts', function () {
    $administrator = administrator(['email' => 'generic-admin@example.test']);
    Hash::shouldReceive('check')->twice()->andReturn(false);

    $this->postJson('/api/v1/auth/login', [
        'email' => 'missing-generic@example.test',
        'password' => 'invalid',
        'device_name' => 'test',
        'role' => 'store_owner',
    ])->assertUnauthorized();
    $this->postJson('/api/v1/auth/login', [
        'email' => $administrator->email,
        'password' => 'invalid',
        'device_name' => 'test',
        'role' => 'store_owner',
    ])->assertUnauthorized();
});

it('expires administrator challenges after ten minutes', function () {
    Notification::fake();
    $administrator = administrator();
    $login = $this->postJson('/api/v1/admin/auth/login', [
        'email' => $administrator->email,
    ])->assertAccepted();
    $code = null;
    Notification::assertSentTo($administrator, AdminLoginOtp::class, function (AdminLoginOtp $notification) use (&$code): bool {
        $code = $notification->code;

        return true;
    });
    $this->travel(11)->minutes();

    $this->postJson('/api/v1/admin/auth/verify-otp', [
        'challenge_id' => $login->json('data.challenge_id'),
        'otp' => $code,
        'device_name' => 'expired',
    ])->assertUnprocessable();
});

it('answers unknown emails exactly like administrators without issuing a usable challenge', function () {
    Notification::fake();
    $shopper = User::factory()->shopper()->create(['email' => 'shopper-probe@example.test']);

    foreach (['nobody@example.test', $shopper->email] as $email) {
        $login = $this->postJson('/api/v1/admin/auth/login', ['email' => $email])
            ->assertAccepted()->assertJsonStructure(['data' => ['challenge_id', 'expires_at']]);

        $this->postJson('/api/v1/admin/auth/verify-otp', [
            'challenge_id' => $login->json('data.challenge_id'),
            'otp' => '123456',
            'device_name' => 'probe',
        ])->assertUnprocessable()->assertJsonValidationErrors('otp');
    }

    Notification::assertNothingSent();
    $this->assertDatabaseCount('administrator_login_challenges', 0);
});

it('rate limits administrator login by email and rejects inactive administrators', function () {
    Notification::fake();
    $administrator = administrator();
    foreach (range(1, 5) as $attempt) {
        $this->postJson('/api/v1/admin/auth/login', ['email' => 'missing-admin@example.test'])->assertAccepted();
    }
    $this->postJson('/api/v1/admin/auth/login', ['email' => 'missing-admin@example.test'])->assertTooManyRequests();

    $administrator->update(['is_active' => false]);
    $this->postJson('/api/v1/admin/auth/login', ['email' => $administrator->email])->assertAccepted();
    Notification::assertNothingSent();
});

it('rate limits administrator login by normalized email across client addresses', function () {
    foreach (range(1, 20) as $attempt) {
        $email = $attempt % 2 === 0 ? 'CASE-LIMIT@example.test' : 'case-limit@example.test';
        $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.{$attempt}"])->postJson('/api/v1/admin/auth/login', [
            'email' => $email,
        ])->assertAccepted();
    }

    $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.21'])->postJson('/api/v1/admin/auth/login', [
        'email' => 'case-limit@example.test',
    ])->assertTooManyRequests();
});

it('returns validation errors for non-scalar administrator rate-limit inputs', function () {
    $this->postJson('/api/v1/admin/auth/login', [
        'email' => ['admin@example.test'],
    ])->assertUnprocessable()->assertJsonValidationErrors('email');

    $this->postJson('/api/v1/admin/auth/verify-otp', [
        'challenge_id' => ['not-a-scalar'],
        'otp' => '123456',
        'device_name' => 'admin-console',
    ])->assertUnprocessable()->assertJsonValidationErrors('challenge_id');
});

it('requires an active verified administrator profile and admin token ability', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $administrator = administrator();

    $this->withToken(bookingActor($shopper))->getJson('/api/v1/admin/plans')->assertForbidden();
    $this->withToken($administrator->createToken('wrong-ability')->plainTextToken)
        ->getJson('/api/v1/admin/plans')->assertForbidden();

    $administrator->update(['is_active' => false]);
    $this->withToken(adminToken($administrator))->getJson('/api/v1/admin/plans')->assertForbidden();
});

it('reviews store applications with document decisions history audit and owner notification', function () {
    Storage::fake('local');
    $administrator = administrator();
    $store = Store::factory()->create([
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
        'reviewed_at' => null,
    ]);
    $store->documents()->delete();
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

    $token = adminToken($administrator);
    $this->withToken($token)->getJson('/api/v1/admin/store-applications?status=pending_review')
        ->assertOk()->assertJsonPath('data.0.id', $store->id);
    $this->withToken($token)->getJson("/api/v1/admin/store-applications/{$store->id}/documents/{$documentIds[0]}")
        ->assertOk()->assertHeader('content-type', 'image/jpeg');

    $missingFile = StoreDocument::findOrFail($documentIds[0])->file()->firstOrFail();
    $missingFile->delete();
    $this->withToken($token)->getJson("/api/v1/admin/store-applications/{$store->id}/documents/{$documentIds[0]}")
        ->assertNotFound();
    $missingFile->restore();

    $this->withToken($token)->withHeader('Idempotency-Key', 'approve-store')->postJson("/api/v1/admin/store-applications/{$store->id}/approve", [
        'document_ids' => $documentIds,
    ])->assertOk()->assertJsonPath('data.status', 'approved');

    expect($store->fresh()->listing_status)->toBe(StoreListingStatus::Active)
        ->and($store->statusHistories()->where('to_status', 'approved')->count())->toBe(1)
        ->and($store->statusHistories()->where('status_type', 'listing')->where('to_status', 'active')->count())->toBe(1)
        ->and($store->owner->user->notifications()->where('type', 'store_application.approved')->count())->toBe(1);
    $this->assertDatabaseHas('audit_logs', ['action' => 'store_application.approved', 'subject_id' => $store->id]);
});

it('requests selected document changes and lets the owner replace and resubmit them', function () {
    Storage::fake('local');
    $administrator = administrator();
    $store = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview]);
    $store->documents()->delete();
    $businessPermitDocumentId = null;
    foreach (DocumentType::cases() as $type) {
        $path = "store-documents/changes/{$type->value}.jpg";
        Storage::disk('local')->put($path, 'private');
        $file = PrivateFile::create([
            'uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => $path,
            'original_name' => "{$type->value}.jpg", 'mime_type' => 'image/jpeg', 'size_bytes' => 7,
        ]);
        $document = StoreDocument::create([
            'store_id' => $store->id, 'private_file_id' => $file->id, 'document_type' => $type,
            'review_status' => DocumentReviewStatus::Pending, 'expires_on' => now()->addYear(),
        ]);
        if ($type === DocumentType::BusinessPermit) {
            $businessPermitDocumentId = $document->id;
        }
    }

    $this->withToken(adminToken($administrator))->withHeader('Idempotency-Key', 'changes-request')
        ->postJson("/api/v1/admin/store-applications/{$store->id}/request-changes", [
            'reason' => 'Business permit image is unreadable.', 'document_ids' => [$businessPermitDocumentId],
        ])->assertOk()->assertJsonPath('data.status', 'changes_requested');
    expect($store->owner->user->notifications()->where('type', 'store_application.changes_requested')->value('message'))
        ->toBe('Your store application was changes requested: Business permit image is unreadable.');

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'replace-requested-document')
        ->post('/api/v1/store-owner/store-application/documents', [
            'document_type' => 'business_permit',
            'document' => UploadedFile::fake()->image('replacement.jpg', 640, 480),
            'expires_on' => now()->addYear()->toDateString(),
        ], ['Accept' => 'application/json'])->assertOk();
    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'resubmit-after-changes')
        ->postJson('/api/v1/store-owner/store-application/submit')
        ->assertOk()->assertJsonPath('data.status', 'pending_review');
});

it('manages listings credit purchases plans and immutable purchase snapshots', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['code' => 'starter', 'name' => 'Starter', 'parcel_credits' => 12, 'price' => '120.00']);
    $createdPayload = ['code' => 'growth', 'name' => 'Growth', 'parcel_credits' => 25, 'price' => '250.00'];
    $requestId = (string) Str::uuid();
    $userAgent = str_repeat('AbotSari-Admin/', 24);

    $this->withToken($token)->postJson('/api/v1/admin/plans', $createdPayload)
        ->assertUnprocessable()->assertJsonValidationErrors('Idempotency-Key');
    $firstCreation = $this->withToken($token)->withHeaders([
        'Idempotency-Key' => 'create-growth-plan',
        'X-Request-Id' => $requestId,
        'User-Agent' => $userAgent,
    ])->postJson('/api/v1/admin/plans', $createdPayload)->assertCreated();
    $replayedCreation = $this->withToken($token)->withHeaders([
        'Idempotency-Key' => 'create-growth-plan',
        'X-Request-Id' => (string) Str::uuid(),
    ])->postJson('/api/v1/admin/plans', $createdPayload)->assertCreated();

    expect($replayedCreation->json('data.id'))->toBe($firstCreation->json('data.id'))
        ->and(AuditLog::where('action', 'credit_plan.created')->where('subject_id', $firstCreation->json('data.id'))->count())->toBe(1);
    $creationAudit = AuditLog::where('action', 'credit_plan.created')->where('subject_id', $firstCreation->json('data.id'))->firstOrFail();
    expect($creationAudit->request_id)->toBe($requestId)
        ->and($creationAudit->ip_address)->toBe('127.0.0.1')
        ->and($creationAudit->user_agent)->toBe($userAgent);
    $this->withToken($token)->withHeader('Idempotency-Key', 'duplicate-growth-code')
        ->postJson('/api/v1/admin/plans', $createdPayload)
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PLAN_CODE_CONFLICT');
    $purchase = StoreCreditPurchase::factory()->create([
        'store_id' => $store->id, 'credit_plan_id' => $plan->id,
        'plan_code' => $plan->code, 'plan_name' => $plan->name,
        'parcel_credits' => $plan->parcel_credits, 'amount' => $plan->price,
        'status' => CreditPurchaseStatus::Pending,
    ]);

    $this->withToken($token)->withHeader('Idempotency-Key', 'listing-off')
        ->postJson("/api/v1/admin/stores/{$store->id}/deactivate", ['reason' => 'Compliance review'])
        ->assertOk()->assertJsonPath('data.listing_status', 'inactive');
    $this->withToken($token)->withHeader('Idempotency-Key', 'listing-on')
        ->postJson("/api/v1/admin/stores/{$store->id}/reactivate", ['reason' => 'Review cleared'])
        ->assertOk()->assertJsonPath('data.listing_status', 'active');

    $this->withToken($token)->getJson('/api/v1/admin/credit-purchases')
        ->assertOk()->assertJsonPath('data.0.id', $purchase->id);

    $this->withToken($token)->patchJson("/api/v1/admin/plans/{$plan->id}", [
        'code' => 'changed', 'name' => 'Starter Plus', 'parcel_credits' => 15, 'price' => '150.00',
    ])->assertUnprocessable()->assertJsonValidationErrors('code');
    $this->withToken($token)->patchJson("/api/v1/admin/plans/{$plan->id}", [
        'name' => 'Starter Plus', 'parcel_credits' => 15, 'price' => '150.00',
    ])->assertOk();
    foreach (range(1, 2) as $attempt) {
        $this->withToken($token)->withHeader('Idempotency-Key', 'deactivate-plan')
            ->postJson("/api/v1/admin/plans/{$plan->id}/deactivate")
            ->assertOk()->assertJsonPath('data.is_active', false);
    }

    expect($purchase->fresh()->plan_code)->toBe('starter')
        ->and($purchase->plan_name)->toBe('Starter')
        ->and($purchase->parcel_credits)->toBe(12)
        ->and(AuditLog::where('subject_type', CreditPlan::class)->where('subject_id', $plan->id)->where('action', 'credit_plan.deactivated')->count())->toBe(1);

    $plan->delete();
    expect(fn () => app(CreditPlanManagementService::class)->setActive($administrator, $plan, true, 'activate-deleted-plan'))
        ->toThrow(BusinessRuleException::class, 'A deleted credit plan cannot be activated.');
    expect(CreditPlan::withTrashed()->findOrFail($plan->id)->is_active)->toBeFalse();
});

it('guards account deactivation and exposes bounded oversight analytics and alerts', function () {
    $administrator = administrator();
    $second = administrator();
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $token = adminToken($administrator);

    $this->withToken($token)->withHeader('Idempotency-Key', 'self-off')
        ->postJson("/api/v1/admin/accounts/{$administrator->id}/deactivate", ['reason' => 'No longer needed'])
        ->assertConflict();
    $this->withToken($token)->withHeader('Idempotency-Key', 'shopper-off')
        ->postJson("/api/v1/admin/accounts/{$shopper->id}/deactivate", ['reason' => 'Confirmed abuse'])
        ->assertOk()->assertJsonPath('data.is_active', false);
    $this->assertDatabaseHas('account_status_histories', ['user_id' => $shopper->id, 'to_status' => 'inactive']);

    foreach (['audit-logs', 'system-activity', 'bookings', 'transactions', 'ratings', 'alerts'] as $endpoint) {
        $this->withToken($token)->getJson("/api/v1/admin/{$endpoint}?per_page=101")
            ->assertUnprocessable()->assertJsonValidationErrors('per_page');
        $this->withToken($token)->getJson("/api/v1/admin/{$endpoint}")
            ->assertOk()->assertJsonStructure(['data']);
    }
    foreach (['overview', 'bookings', 'stores'] as $endpoint) {
        $this->withToken($token)->getJson("/api/v1/admin/analytics/{$endpoint}?from=".now()->subDays(367)->toDateString().'&to='.now()->toDateString())
            ->assertUnprocessable();
        $this->withToken($token)->getJson("/api/v1/admin/analytics/{$endpoint}")->assertOk()->assertJsonStructure(['data']);
    }

    $failedAt = now()->subMinute()->startOfSecond();
    DB::table('failed_jobs')->insert([
        'uuid' => (string) Str::uuid(),
        'connection' => 'database',
        'queue' => 'default',
        'payload' => '{}',
        'exception' => 'protected details',
        'failed_at' => $failedAt,
    ]);
    $deadLetter = OutboxEvent::create([
        'aggregate_type' => NotificationModel::class,
        'aggregate_id' => 123,
        'event_type' => 'notification.push',
        'payload' => ['notification_id' => 123, 'provider_body' => 'must-not-appear'],
        'status' => 'dead_letter',
        'attempts' => 1,
        'available_at' => now()->subMinute(),
        'dead_lettered_at' => now(),
        'last_error' => 'provider_permission_denied secret-device-token https://private.test/file',
    ]);
    $alerts = $this->withToken($token)->getJson('/api/v1/admin/alerts')->assertOk();
    expect(collect($alerts->json('data'))->firstWhere('type', 'failed_job')['occurred_at'])
        ->toBe($failedAt->toIso8601String());
    $pushAlert = collect($alerts->json('data'))->firstWhere('id', "outbox:{$deadLetter->id}");
    expect($pushAlert['context'])->toBe(['event_id' => $deadLetter->id, 'event_type' => 'notification.push', 'attempts' => 1])
        ->and(json_encode($pushAlert))->not->toContain('secret-device-token', 'private.test', 'must-not-appear', 'provider_permission_denied');

    expect($second->refresh()->is_active)->toBeTrue();
});

it('treats administrator account search wildcard characters literally', function () {
    $administrator = administrator();
    $percent = User::factory()->shopper()->create(['first_name' => 'Literal%Match']);
    $underscore = User::factory()->shopper()->create(['last_name' => 'Literal_Match']);
    User::factory()->shopper()->create(['first_name' => 'LiteralXMatch', 'last_name' => 'LiteralYMatch']);

    $percentResults = $this->withToken(adminToken($administrator))->getJson('/api/v1/admin/accounts?search=%25')->assertOk()->json('data');
    $underscoreResults = $this->withToken(adminToken($administrator))->getJson('/api/v1/admin/accounts?search=_')->assertOk()->json('data');

    expect(collect($percentResults)->pluck('id')->all())->toBe([$percent->id])
        ->and(collect($underscoreResults)->pluck('id')->all())->toBe([$underscore->id]);
});

it('provisions passwordless administrators from the console and restores revoked ones', function () {
    $this->artisan('admin:provision', ['email' => 'New-Admin@example.test'])
        ->expectsQuestion('First name', 'Nina')
        ->expectsQuestion('Last name', 'Reyes')
        ->expectsOutput('Administrator provisioned. They sign in with a code sent to this email.')
        ->assertSuccessful();

    $administrator = User::query()->where('email', 'new-admin@example.test')->firstOrFail();
    expect($administrator->role)->toBe(UserRole::Administrator)
        ->and($administrator->is_active)->toBeTrue()
        ->and($administrator->email_verified_at)->not->toBeNull()
        ->and($administrator->administratorProfile)->not->toBeNull();
    $this->assertDatabaseHas('audit_logs', ['subject_id' => $administrator->id, 'action' => 'administrator.provisioned']);

    $administrator->update(['is_active' => false, 'deactivated_at' => now()]);
    $this->artisan('admin:provision', ['email' => $administrator->email])
        ->expectsConfirmation("Restore administrator access for {$administrator->email}?", 'yes')
        ->expectsOutput('Administrator access restored.')
        ->assertSuccessful();

    expect($administrator->fresh()->is_active)->toBeTrue()
        ->and($administrator->fresh()->deactivated_at)->toBeNull();
    $this->assertDatabaseHas('audit_logs', ['subject_id' => $administrator->id, 'action' => 'administrator.restored']);
});

it('revokes administrators from the console, ending sessions and future sign-ins', function () {
    Notification::fake();
    $administrator = administrator(['email' => 'revoke-admin@example.test']);
    $accessToken = $administrator->createToken('existing-admin-session', ['admin']);
    $device = Device::create([
        'user_id' => $administrator->id, 'personal_access_token_id' => $accessToken->accessToken->id,
        'platform' => 'android', 'push_token' => 'revoked-admin-device',
        'push_token_hash' => hash('sha256', 'revoked-admin-device'),
    ]);

    $this->artisan('admin:revoke', ['email' => $administrator->email])
        ->expectsConfirmation("Revoke administrator access for {$administrator->email}?", 'yes')
        ->expectsOutput('Administrator revoked and sessions ended.')
        ->assertSuccessful();

    expect($administrator->fresh()->is_active)->toBeFalse()
        ->and($administrator->tokens()->count())->toBe(0)
        ->and($device->fresh()->revoked_at)->not->toBeNull();
    $this->assertDatabaseHas('audit_logs', [
        'actor_user_id' => $administrator->id,
        'subject_id' => $administrator->id,
        'action' => 'administrator.revoked',
        'outcome' => 'success',
    ]);

    $this->postJson('/api/v1/admin/auth/login', ['email' => $administrator->email])->assertAccepted();
    Notification::assertNothingSent();

    $this->artisan('admin:list')->expectsOutputToContain('revoke-admin@example.test')->assertSuccessful();
});

it('refuses to deactivate or reactivate administrators through the admin api', function () {
    $administrator = administrator();
    $other = administrator();
    $token = adminToken($administrator);

    $this->withToken($token)->withHeader('Idempotency-Key', 'admin-off')
        ->postJson("/api/v1/admin/accounts/{$other->id}/deactivate", ['reason' => 'Member left the team'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'ADMINISTRATOR_MANAGED_BY_CONSOLE');
    expect($other->fresh()->is_active)->toBeTrue();

    $other->update(['is_active' => false, 'deactivated_at' => now()]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'admin-on')
        ->postJson("/api/v1/admin/accounts/{$other->id}/reactivate", ['reason' => 'Member came back'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'ADMINISTRATOR_MANAGED_BY_CONSOLE');
    expect($other->fresh()->is_active)->toBeFalse();
});

it('revokes sessions and devices after administrator deactivation and never restores them', function () {
    $administrator = administrator();
    administrator();
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $accessToken = $shopper->createToken('phone');
    $device = Device::create([
        'user_id' => $shopper->id, 'personal_access_token_id' => $accessToken->accessToken->id,
        'platform' => 'android', 'push_token' => 'admin-deactivation-device',
        'push_token_hash' => hash('sha256', 'admin-deactivation-device'),
    ]);
    $token = adminToken($administrator);

    $this->withToken($token)->withHeader('Idempotency-Key', 'deactivate-with-session')
        ->postJson("/api/v1/admin/accounts/{$shopper->id}/deactivate", ['reason' => 'Account holder requested closure'])
        ->assertOk();
    expect($shopper->tokens()->count())->toBe(0)
        ->and($device->fresh()->revoked_at)->not->toBeNull();

    $this->withToken($token)->withHeader('Idempotency-Key', 'reactivate-without-session')
        ->postJson("/api/v1/admin/accounts/{$shopper->id}/reactivate", ['reason' => 'Identity reverified'])
        ->assertOk()->assertJsonPath('data.is_active', true);
    expect($shopper->tokens()->count())->toBe(0)
        ->and($device->fresh()->revoked_at)->not->toBeNull();
});

it('aggregates administrator booking and store analytics in the requested range', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $firstDay = now()->subDays(2)->startOfDay()->addHours(9);
    $secondDay = now()->subDay()->startOfDay()->addHours(10);
    $firstStore = Store::factory()->create([
        'created_at' => $firstDay,
        'application_status' => StoreApplicationStatus::Approved,
        'listing_status' => StoreListingStatus::Active,
    ]);
    $secondStore = Store::factory()->create([
        'created_at' => $secondDay,
        'application_status' => StoreApplicationStatus::PendingReview,
        'listing_status' => StoreListingStatus::Inactive,
    ]);
    $outsideStore = Store::factory()->create(['created_at' => now()->subDays(40)]);
    $firstStore->settings()->update(['max_parcel_capacity' => 8, 'reserved_parcel_count' => 2, 'current_parcel_count' => 3]);
    $secondStore->settings()->update(['max_parcel_capacity' => 5, 'reserved_parcel_count' => 1, 'current_parcel_count' => 1]);

    $firstBooking = Booking::factory()->create([
        'store_id' => $firstStore->id,
        'booking_type' => BookingType::PreScheduled,
        'status' => BookingStatus::Completed,
        'created_at' => $firstDay,
    ]);
    $secondBooking = Booking::factory()->create([
        'store_id' => $secondStore->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
        'created_at' => $secondDay,
    ]);
    Rating::create([
        'booking_id' => $firstBooking->id,
        'shopper_profile_id' => $firstBooking->shopper_profile_id,
        'store_id' => $firstStore->id,
        'score' => 4,
    ]);
    Rating::create([
        'booking_id' => $secondBooking->id,
        'shopper_profile_id' => $secondBooking->shopper_profile_id,
        'store_id' => $secondStore->id,
        'score' => 5,
    ]);
    $outsideBooking = Booking::factory()->create(['store_id' => $outsideStore->id, 'created_at' => now()->subDays(40)]);
    Rating::create([
        'booking_id' => $outsideBooking->id,
        'shopper_profile_id' => $outsideBooking->shopper_profile_id,
        'store_id' => $outsideStore->id,
        'score' => 1,
    ]);

    $query = '?from='.now()->subDays(3)->toDateString().'&to='.now()->toDateString();
    $bookings = $this->withToken($token)->getJson('/api/v1/admin/analytics/bookings'.$query)->assertOk()->json('data');
    $stores = $this->withToken($token)->getJson('/api/v1/admin/analytics/stores'.$query)->assertOk()->json('data');

    expect($bookings['by_type'])->toMatchArray(['pre_scheduled' => 1, 'on_demand' => 1])
        ->and($bookings['by_status'])->toMatchArray(['completed' => 1, 'active' => 1])
        ->and($bookings['by_day'])->toMatchArray([$firstDay->toDateString() => 1, $secondDay->toDateString() => 1])
        ->and($stores['by_application_status'])->toMatchArray(['approved' => 1, 'pending_review' => 1])
        ->and($stores['by_listing_status'])->toMatchArray(['active' => 1, 'inactive' => 1])
        ->and($stores['capacity'])->toBe(['maximum' => 13, 'reserved' => 3, 'held' => 4])
        ->and($stores['average_rating'])->toBe(4.5);

    $futureQuery = '?from='.now()->addDays(10)->toDateString().'&to='.now()->addDays(11)->toDateString();
    $this->withToken($token)->getJson('/api/v1/admin/analytics/stores'.$futureQuery)
        ->assertOk()
        ->assertJsonPath('data.average_rating', null);

    $this->withToken($token)->json('GET', '/api/v1/admin/analytics/overview', ['from' => null, 'to' => null])
        ->assertOk()
        ->assertJsonPath('data.range.from', now('Asia/Manila')->subDays(29)->toDateString())
        ->assertJsonPath('data.range.to', now('Asia/Manila')->toDateString());
});

it('sanitizes nullable audit subjects and payment reference hints for administrators', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $audit = AuditLog::create([
        'actor_user_id' => $administrator->id,
        'subject_type' => null,
        'subject_id' => null,
        'action' => 'system.checked',
        'outcome' => 'success',
        'occurred_at' => now(),
    ]);
    $references = collect(['1234', 'REFERENCE-5678', null])->map(fn (?string $reference): PaymentReference => PaymentReference::create([
        'purpose' => PaymentPurpose::ServiceFee,
        'submitted_by_user_id' => $administrator->id,
        'payment_method' => PaymentMethod::Gcash,
        'amount' => '100.00',
        'currency' => 'PHP',
        'external_reference' => $reference,
        'status' => PaymentStatus::Submitted,
        'submitted_at' => now(),
    ]));

    $auditData = collect($this->withToken($token)->getJson('/api/v1/admin/audit-logs')->assertOk()->json('data'));
    $transactionData = collect($this->withToken($token)->getJson('/api/v1/admin/transactions')->assertOk()->json('data'));

    expect($auditData->firstWhere('id', $audit->id)['subject_type'])->toBeNull()
        ->and($transactionData->firstWhere('id', $references[0]->id)['external_reference_hint'])->toBe('****')
        ->and($transactionData->firstWhere('id', $references[1]->id)['external_reference_hint'])->toBe('***5678')
        ->and($transactionData->firstWhere('id', $references[2]->id)['external_reference_hint'])->toBeNull();
});

it('rolls back account deactivation when device revocation fails', function () {
    $administrator = administrator();
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $accessToken = $shopper->createToken('phone');
    $device = Device::create([
        'user_id' => $shopper->id,
        'personal_access_token_id' => $accessToken->accessToken->id,
        'platform' => 'android',
        'push_token' => 'rollback-device',
        'push_token_hash' => hash('sha256', 'rollback-device'),
    ]);
    $failed = false;
    DB::listen(function ($query) use (&$failed): void {
        if (! $failed && str_contains(strtolower($query->sql), 'update') && str_contains(strtolower($query->sql), 'devices')) {
            $failed = true;
            throw new RuntimeException('Device revocation failed.');
        }
    });

    expect(fn () => app(AccountOversightService::class)->deactivate($administrator, $shopper, 'Requested closure', 'rollback-deactivation'))
        ->toThrow(RuntimeException::class);

    expect($shopper->fresh()->is_active)->toBeTrue()
        ->and($shopper->tokens()->count())->toBe(1)
        ->and($device->fresh()->revoked_at)->toBeNull()
        ->and($shopper->accountStatusHistories()->count())->toBe(0)
        ->and(AuditLog::where('action', 'account.deactivated')->where('subject_id', $shopper->id)->exists())->toBeFalse();
});

it('creates administrator notifications and outbox events atomically', function () {
    $recipient = User::factory()->create();
    $eventName = 'eloquent.creating: '.OutboxEvent::class;
    Event::listen($eventName, fn () => throw new RuntimeException('Outbox write failed.'));

    try {
        expect(fn () => app(AdminActivityRecorder::class)->notify($recipient, 'account.updated', 'Account updated', 'Your account changed.'))
            ->toThrow(RuntimeException::class);
    } finally {
        Event::forget($eventName);
    }

    expect(NotificationModel::query()->count())->toBe(0)
        ->and(OutboxEvent::query()->count())->toBe(0);
});
