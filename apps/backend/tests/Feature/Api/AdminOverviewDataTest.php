<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Device;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\OperationalHeartbeat;
use App\Models\Parcel;
use App\Models\PrivateFile;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\StoreDocument;
use App\Models\User;
use App\Services\Geo\PsgcLocator;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

// A Cebu City pin (Central Visayas) and a Quezon City pin (NCR).
const CEBU = ['latitude' => 10.3157, 'longitude' => 123.8854];
const QUEZON_CITY = ['latitude' => 14.6760, 'longitude' => 121.0437];

beforeEach(function () {
    // 30 Oct 2026, 18:00 UTC is already 31 Oct in Manila: every range below is a Manila range.
    $this->travelTo(CarbonImmutable::parse('2026-10-30 18:00', 'UTC'));
    $this->token = adminToken(administrator());
});

function manila(string $at): CarbonImmutable
{
    return CarbonImmutable::parse($at, 'Asia/Manila')->utc();
}

it('keeps every new admin read behind the administrator gate', function () {
    $shopper = User::factory()->shopper()->create();
    app('auth')->forgetGuards();
    $token = $shopper->createToken('shopper')->plainTextToken;

    foreach (['analytics/money', 'analytics/regions', 'attention'] as $endpoint) {
        $this->withToken($token)->getJson("/api/v1/admin/{$endpoint}")->assertForbidden();
    }
    app('auth')->forgetGuards();
    foreach (['analytics/money', 'analytics/regions'] as $endpoint) {
        $this->withToken($this->token)->getJson("/api/v1/admin/{$endpoint}?from=2026-10-10&to=2026-10-01")->assertUnprocessable();
    }
});

it('defaults analytics to the last 30 Manila days and buckets days in Manila', function () {
    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/bookings')->assertOk()
        ->assertJsonPath('data.range', ['from' => '2026-10-02', 'to' => '2026-10-31']);

    $store = Store::factory()->create();
    // 15:30 UTC on the 20th is 23:30 on the 20th in Manila; 16:30 UTC is already the 21st.
    Booking::factory()->create(['store_id' => $store->id, 'created_at' => CarbonImmutable::parse('2026-10-20 15:30', 'UTC')]);
    Booking::factory()->create(['store_id' => $store->id, 'created_at' => CarbonImmutable::parse('2026-10-20 16:30', 'UTC')]);
    // 23:00 UTC on the 19th is the 20th in Manila; outside a range that starts on the 21st.
    Booking::factory()->create(['store_id' => $store->id, 'created_at' => CarbonImmutable::parse('2026-10-19 15:59', 'UTC')]);

    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/bookings?from=2026-10-20&to=2026-10-21')->assertOk()
        ->assertJsonPath('data.total', 2)
        ->assertJsonPath('data.by_day', ['2026-10-20' => 1, '2026-10-21' => 1]);
});

it('counts shoppers by role and approved stores apart from applications', function () {
    User::factory()->shopper()->create(['created_at' => manila('2026-10-25 09:00')]);
    User::factory()->shopper()->create(['created_at' => manila('2026-09-01 09:00')]);
    User::factory()->storeOwner()->create(); // other roles are not shoppers
    Store::factory()->create(['reviewed_at' => manila('2026-10-26 10:00')]);
    Store::factory()->create(['reviewed_at' => manila('2026-08-01 10:00'), 'listing_status' => StoreListingStatus::Inactive]);
    Store::factory()->create(['application_status' => StoreApplicationStatus::Draft, 'reviewed_at' => null]);

    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/overview?from=2026-10-01&to=2026-10-31')->assertOk()
        ->assertJsonPath('data.shoppers', 2)
        ->assertJsonPath('data.new_shoppers', 1)
        ->assertJsonPath('data.shoppers_by_day', ['2026-10-25' => 1])
        ->assertJsonPath('data.approved_stores', 2)
        ->assertJsonPath('data.listed_stores', 1)
        ->assertJsonPath('data.new_stores', 1)
        ->assertJsonPath('data.stores_by_day', ['2026-10-26' => 1])
        ->assertJsonPath('data.stores', 3)
        ->assertJsonPath('data.bookings', 0);
});

it('reports network parcel space, near-full stores and the busiest stores', function () {
    $busy = Store::factory()->create(['name' => 'JM Sari-Sari', 'created_at' => manila('2025-01-01 09:00')]);
    $busy->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 6, 'reserved_parcel_count' => 3]);
    $quiet = Store::factory()->create(['name' => 'Quiet Store']);
    $quiet->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 1, 'reserved_parcel_count' => 0]);
    $unlisted = Store::factory()->create(['listing_status' => StoreListingStatus::Inactive]);
    $unlisted->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 10]);
    Booking::factory()->count(3)->create(['store_id' => $busy->id, 'created_at' => manila('2026-10-20 10:00')]);
    Booking::factory()->create(['store_id' => $quiet->id, 'created_at' => manila('2026-10-21 10:00')]);
    Booking::factory()->create(['store_id' => $quiet->id, 'created_at' => manila('2026-08-21 10:00')]);

    $data = $this->withToken($this->token)->getJson('/api/v1/admin/analytics/stores?from=2026-10-01&to=2026-10-31')->assertOk()->json('data');

    expect($data['network_capacity'])->toBe(['maximum' => 20, 'reserved' => 3, 'held' => 7])
        ->and($data['near_full_stores'])->toBe(1)
        ->and($data['busiest'])->toBe([
            ['id' => $busy->id, 'name' => 'JM Sari-Sari', 'barangay' => $busy->barangay, 'city' => $busy->city, 'bookings' => 3],
            ['id' => $quiet->id, 'name' => 'Quiet Store', 'barangay' => $quiet->barangay, 'city' => $quiet->city, 'bookings' => 1],
        ]);
});

it('keeps credit sales and store fees as separate money', function () {
    $store = Store::factory()->create();
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'amount' => '120.00', 'status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => manila('2026-10-05 23:30')]);
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'amount' => '80.50', 'status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => manila('2026-10-06 08:00')]);
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'amount' => '999.00', 'status' => CreditPurchaseStatus::Failed]);
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id,
        'status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed,
        'service_fee' => '45.00', 'completed_at' => manila('2026-10-06 12:00'),
    ]);
    $booking->paymentReferences()->create([
        'purpose' => 'service_fee', 'submitted_by_user_id' => $shopper->id, 'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => 'cash', 'amount' => '45.00', 'currency' => 'PHP', 'status' => 'confirmed', 'submitted_at' => now(), 'verified_at' => now(),
    ]);

    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/money?from=2026-10-01&to=2026-10-31')->assertOk()
        ->assertJsonPath('data.credit_sales.total', '200.50')->assertJsonPath('data.credit_sales.purchases', 2)
        ->assertJsonPath('data.credit_sales.by_day', ['2026-10-05' => '120.00', '2026-10-06' => '80.50'])
        ->assertJsonPath('data.store_fees.total', '45.00')->assertJsonPath('data.store_fees.bookings', 1)
        ->assertJsonPath('data.store_fees.by_day', ['2026-10-06' => '45.00']);
});

it('places stores in regions from their pins and counts them per region', function () {
    $locator = app(PsgcLocator::class);
    expect($locator->place(CEBU['latitude'], CEBU['longitude'])['region_code'])->toBe('700000000')
        ->and($locator->place(QUEZON_CITY['latitude'], QUEZON_CITY['longitude'])['region_code'])->toBe('1300000000')
        ->and($locator->place(15.0, 117.0)['region_code'])->toBeNull(); // West Philippine Sea

    $cebu = Store::factory()->create(CEBU);
    Store::factory()->create([...CEBU, 'listing_status' => StoreListingStatus::Inactive]);
    $moved = Store::factory()->create(QUEZON_CITY);
    Store::factory()->create(['latitude' => 15.0, 'longitude' => 117.0]);
    Booking::factory()->count(2)->create(['store_id' => $cebu->id, 'created_at' => manila('2026-10-20 10:00')]);
    expect($moved->region_code)->toBe('1300000000');
    $moved->update(CEBU);
    expect($moved->fresh()->region_code)->toBe('700000000');

    $data = $this->withToken($this->token)->getJson('/api/v1/admin/analytics/regions?from=2026-10-01&to=2026-10-31')->assertOk()->json('data');
    $regions = collect($data['regions'])->keyBy('code');

    expect($regions)->toHaveCount(18)
        ->and($regions['700000000'])->toBe(['code' => '700000000', 'name' => 'Central Visayas', 'stores' => 3, 'listed_stores' => 2, 'bookings' => 2])
        ->and($regions['1300000000']['stores'])->toBe(0)
        ->and($data['unplaced_stores'])->toBe(1);
});

it('lists waiting applications oldest first when asked', function () {
    $newer = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, 'submitted_at' => now()->subHour()]);
    $older = Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, 'submitted_at' => now()->subDays(2)]);

    $this->withToken($this->token)->getJson('/api/v1/admin/store-applications?status=pending_review&sort=oldest&per_page=4')->assertOk()
        ->assertJsonPath('data.0.id', $older->id)->assertJsonPath('data.1.id', $newer->id);
    $this->withToken($this->token)->getJson('/api/v1/admin/store-applications?status=pending_review')->assertOk()
        ->assertJsonPath('data.0.id', $newer->id);
});

it('answers all clear when nothing needs attention', function () {
    OperationalHeartbeat::create(['name' => 'scheduler', 'last_seen_at' => now()]);
    OperationalHeartbeat::create(['name' => 'queue', 'last_seen_at' => now()]);

    $this->withToken($this->token)->getJson('/api/v1/admin/attention')->assertOk()
        ->assertJsonPath('data.alerts', ['errors' => 0, 'warnings' => 0])
        ->assertJsonPath('data.applications_waiting', ['count' => 0, 'oldest_submitted_at' => null])
        ->assertJsonPath('data.deferred_cod_overdue', ['count' => 0, 'amount' => '0.00'])
        ->assertJsonPath('data.failed_checkouts.count', 0)
        ->assertJsonPath('data.low_credit_stores.count', 0)
        ->assertJsonPath('data.near_full_stores.count', 0)
        ->assertJsonPath('data.unanswered_on_demand.count', 0)
        ->assertJsonPath('data.expiring_documents.count', 0)
        ->assertJsonPath('data.system.scheduler.stale', false)
        ->assertJsonPath('data.system.queue.stale', false)
        ->assertJsonPath('data.system.failed_jobs_24h', 0)
        ->assertJsonPath('data.system.push', ['sent' => 0, 'failed' => 0, 'delivery_rate' => null]);
});

it('counts every check that needs a hand', function () {
    // Applications: two waiting, the oldest submitted 3 days ago.
    Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, 'submitted_at' => now()->subDays(3)->startOfSecond()]);
    Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, 'submitted_at' => now()->subDay()]);

    // A listed store at 9 of 10 (near full) whose 10 factory credits are mostly reserved (5 available: low).
    $store = Store::factory()->create();
    $store->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 4, 'reserved_parcel_count' => 5]);
    Store::factory()->create(); // 10 available, 0 used: neither low nor near full

    // Deferred COD: one overdue, one still inside its seven days.
    foreach ([now()->subDay(), now()->addDays(3)] as $due) {
        $parcel = Parcel::factory()->create(['booking_id' => Booking::factory()->create(['store_id' => $store->id])->id, 'status' => ParcelStatus::Received, 'is_cod' => true, 'cod_amount' => '650.00']);
        DeferredCodRecord::create(['parcel_id' => $parcel->id, 'cod_amount' => '650.00', 'max_coverage' => '650.00', 'status' => DeferredCodStatus::PaidByStore, 'requested_at' => now()->subDays(8), 'accepted_at' => now()->subDays(8), 'paid_by_store_at' => now()->subDays(8), 'reimbursement_due_at' => $due]);
    }

    // Checkouts: one failed today, one failed last week.
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Failed, 'failed_at' => now()->subHours(2)]);
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Failed, 'failed_at' => now()->subDays(7)]);

    // On-Demand: one waiting for the store, one already accepted.
    Booking::factory()->create(['store_id' => $store->id, 'booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Pending]);
    Booking::factory()->create(['store_id' => $store->id, 'booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Active]);

    // Documents on the approved store: one expiring in 20 days, one next year.
    foreach (['+20 days', '+1 year'] as $offset) {
        $file = PrivateFile::create(['uploaded_by_user_id' => $store->owner->user_id, 'disk' => 'local', 'path' => 'store-documents/'.Str::uuid().'.jpg', 'original_name' => 'permit.jpg', 'mime_type' => 'image/jpeg', 'size_bytes' => 7, 'checksum_sha256' => hash('sha256', 'x')]);
        StoreDocument::create(['store_id' => $store->id, 'private_file_id' => $file->id, 'document_type' => DocumentType::cases()[0], 'review_status' => DocumentReviewStatus::Approved, 'expires_on' => now('Asia/Manila')->modify($offset)->toDateString()]);
    }

    // Server: a failed job and a stale scheduler (the queue heartbeat never ran).
    DB::table('failed_jobs')->insert(['uuid' => (string) Str::uuid(), 'connection' => 'database', 'queue' => 'default', 'payload' => '{}', 'exception' => 'x', 'failed_at' => now()->subHour()]);
    OperationalHeartbeat::create(['name' => 'scheduler', 'last_seen_at' => now()->subMinutes(12)]);

    // Push: three sent, one failed in the last day.
    $user = User::factory()->create();
    $device = Device::create(['user_id' => $user->id, 'platform' => 'android', 'push_token' => 'token', 'push_token_hash' => hash('sha256', 'token')]);
    $notification = Notification::create(['recipient_user_id' => $user->id, 'type' => 'booking.accepted', 'title' => 'Accepted', 'message' => 'Accepted.']);
    foreach (['sent', 'sent', 'sent', 'failed'] as $status) {
        NotificationDelivery::create(['notification_id' => $notification->id, 'device_id' => $device->id, 'channel' => 'push', 'status' => $status]);
    }

    $this->withToken($this->token)->getJson('/api/v1/admin/attention')->assertOk()
        ->assertJsonPath('data.alerts', ['errors' => 1, 'warnings' => 2])
        ->assertJsonPath('data.applications_waiting', ['count' => 2, 'oldest_submitted_at' => now()->subDays(3)->startOfSecond()->toIso8601String()])
        ->assertJsonPath('data.deferred_cod_overdue', ['count' => 1, 'amount' => '650.00'])
        ->assertJsonPath('data.failed_checkouts.count', 1)
        ->assertJsonPath('data.low_credit_stores.count', 1)
        ->assertJsonPath('data.near_full_stores.count', 1)
        ->assertJsonPath('data.unanswered_on_demand.count', 1)
        ->assertJsonPath('data.expiring_documents.count', 1)
        ->assertJsonPath('data.system.scheduler.stale', true)
        ->assertJsonPath('data.system.queue', ['last_seen_at' => null, 'stale' => true])
        ->assertJsonPath('data.system.failed_jobs_24h', 1)
        ->assertJsonPath('data.system.push', ['sent' => 3, 'failed' => 1, 'delivery_rate' => 0.75]);
});

it('keeps the admin verify-otp messages the console matches on', function () {
    // apps/admin/src/features/auth/messages.ts matches these exact strings; change both together.
    $source = file_get_contents(app_path('Services/Admin/AdminAuthenticationService.php'));

    expect($source)->toContain('This administrator login challenge is invalid or expired.')
        ->toContain('This administrator login challenge cannot be used from this address.')
        ->toContain('The administrator login code is invalid.');
});

it('serves empty maps as JSON objects and takes plain calendar dates only', function () {
    $range = '?from=2026-10-01&to=2026-10-02';
    expect($this->withToken($this->token)->getJson('/api/v1/admin/analytics/bookings'.$range)->assertOk()->getContent())
        ->toContain('"by_type":{}', '"by_status":{}', '"by_day":{}');
    expect($this->withToken($this->token)->getJson('/api/v1/admin/analytics/money'.$range)->assertOk()->getContent())
        ->toContain('"by_day":{}');
    expect($this->withToken($this->token)->getJson('/api/v1/admin/analytics/overview'.$range)->assertOk()->getContent())
        ->toContain('"shoppers_by_day":{}', '"stores_by_day":{}');

    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/bookings?from=tomorrow&to=2026-10-02')
        ->assertUnprocessable()->assertJsonValidationErrors('from');
});
