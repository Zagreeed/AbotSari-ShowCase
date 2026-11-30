<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use App\Models\Store;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;

uses(RefreshDatabase::class);

// The Store Owner Bookings page reads two lists: Requests (`pending`) and Payments
// (`payment_required`, each booking carrying the payments still waiting on the store).

function pageBooking(Store $store, array $attributes = []): Booking
{
    return Booking::factory()->for($store)->create($attributes);
}

function pageReference(Booking $booking, array $attributes = []): PaymentReference
{
    return PaymentReference::factory()->for($booking)->create($attributes);
}

it('lists only this owner\'s pending requests, reply deadline first, with the shopper name', function () {
    $store = Store::factory()->create();
    $this->travelTo('2026-09-28 10:00:00');
    $scheduled = pageBooking($store, ['created_at' => now()->subMinutes(30)]);
    $walkIn = pageBooking($store, ['booking_type' => BookingType::WalkIn, 'created_at' => now()->subMinutes(20)]);
    $later = pageBooking($store, ['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->addMinutes(9), 'created_at' => now()->subMinutes(1)]);
    $sooner = pageBooking($store, ['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->addMinutes(3), 'created_at' => now()->subMinutes(7)]);
    pageBooking($store, ['status' => BookingStatus::PaymentRequired]);
    pageBooking(Store::factory()->create());

    $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=pending&sort=deadline')
        ->assertOk()
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('data.*.id', [$sooner->id, $later->id, $scheduled->id, $walkIn->id])
        ->assertJsonPath('data.0.shopper.last_initial', mb_substr($sooner->shopper->user->last_name, 0, 1).'.')
        ->assertJsonPath('data.0.decision_requires_booking_qr', false)
        ->assertJsonPath('data.3.decision_requires_booking_qr', true)
        ->assertJsonPath('data.0.open_payment_references', []);
});

it('leaves Walk-Ins out of Requests and its count when asked, since only a QR scan decides them', function () {
    $store = Store::factory()->create();
    $onDemand = pageBooking($store, ['booking_type' => BookingType::OnDemand, 'response_deadline_at' => now()->addMinutes(5)]);
    // Its earlier deadline must not lead the dashboard either.
    pageBooking($store, ['booking_type' => BookingType::WalkIn, 'response_deadline_at' => now()->addMinute()]);
    $owner = bookingActor($store->owner->user);

    $this->withToken($owner)
        ->getJson('/api/v1/store-owner/bookings?status=pending&exclude_booking_type=walk_in')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.*.id', [$onDemand->id]);
    $this->withToken($owner)
        ->getJson('/api/v1/store-owner/dashboard/summary')
        ->assertOk()
        ->assertJsonPath('data.pending_requests', 1)
        ->assertJsonPath('data.next_response_deadline_at', fn ($at) => $at !== null && Carbon::parse($at)->equalTo($onDemand->response_deadline_at));
    $this->withToken($owner)
        ->getJson('/api/v1/store-owner/bookings?exclude_booking_type=bogus')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('exclude_booking_type');
});

it('embeds the payments still waiting on the store and the deadline in force', function () {
    $store = Store::factory()->create();
    $this->travelTo('2026-09-28 10:00:00');

    $proof = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_method' => PaymentMethod::Gcash, 'payment_due_at' => now()->addMinutes(20)]);
    $submitted = pageReference($proof, ['amount' => '738.00', 'proof_file_id' => null]);
    pageReference($proof, ['status' => PaymentStatus::Rejected]);
    pageReference($proof, ['status' => PaymentStatus::Submitted, 'purpose' => PaymentPurpose::Adjustment]);

    // A rejected receipt opens a correction window, which replaces the original one.
    $corrected = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_method' => PaymentMethod::Maya, 'payment_due_at' => now()->subMinutes(5), 'payment_correction_due_at' => now()->addMinutes(10)]);

    $cash = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'booking_type' => BookingType::WalkIn, 'payment_due_at' => now()->addMinutes(25)]);
    $cashDue = pageReference($cash, ['status' => PaymentStatus::CashDue, 'payment_method' => PaymentMethod::Cash, 'external_reference' => null]);

    $response = $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=payment_required&sort=deadline')
        ->assertOk()
        ->assertJsonPath('data.*.id', [$corrected->id, $proof->id, $cash->id])
        ->assertJsonPath('data.0.payment_deadline_at', $corrected->payment_correction_due_at->toIso8601String())
        ->assertJsonPath('data.0.open_payment_references', [])
        ->assertJsonPath('data.1.payment_deadline_at', $proof->payment_due_at->toIso8601String())
        ->assertJsonPath('data.1.open_payment_references', [[
            'id' => $submitted->id,
            'payment_method' => 'gcash',
            'status' => 'submitted',
            'amount' => '738.00',
            'expected_amount' => '738.00',
            'proof_available' => false,
            'submitted_at' => $submitted->submitted_at->toIso8601String(),
        ]])
        ->assertJsonPath('data.2.open_payment_references.0.id', $cashDue->id)
        ->assertJsonPath('data.2.open_payment_references.0.status', 'cash_due');

    // The tab count is the list total: every payment_required booking is either ready to
    // verify (a submitted receipt) or still waiting on the shopper.
    [$ready, $waiting] = collect($response->json('data'))
        ->partition(fn (array $row) => collect($row['open_payment_references'])->contains('status', 'submitted'));
    expect($ready->pluck('id')->values()->all())->toBe([$proof->id])
        ->and($waiting->pluck('id')->values()->all())->toBe([$corrected->id, $cash->id])
        ->and($response->json('meta.total'))->toBe($ready->count() + $waiting->count());
});

it('reports an empty page when nothing is waiting', function (string $status) {
    $store = Store::factory()->create();
    pageBooking($store, ['status' => BookingStatus::Active]);

    $this->withToken(bookingActor($store->owner->user))
        ->getJson("/api/v1/store-owner/bookings?status={$status}&sort=deadline")
        ->assertOk()
        ->assertJsonPath('meta.total', 0)
        ->assertJsonPath('data', []);
})->with(['pending', 'payment_required']);

it('pages the list', function () {
    $store = Store::factory()->create();
    $bookings = collect(range(1, 3))->map(fn (int $i) => pageBooking($store, ['created_at' => now()->subMinutes(10 - $i)]));

    $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=pending&sort=deadline&per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonPath('meta.last_page', 2)
        ->assertJsonPath('data.*.id', [$bookings[2]->id]);
});

it('never shows another owner\'s bookings and refuses a user with no store', function () {
    $mine = Store::factory()->create();
    $theirs = pageBooking(Store::factory()->create(), ['status' => BookingStatus::PaymentRequired]);
    pageReference($theirs);

    $this->withToken(bookingActor($mine->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=payment_required')
        ->assertOk()
        ->assertJsonPath('meta.total', 0);

    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $this->withToken(bookingActor($shopper))
        ->getJson('/api/v1/store-owner/bookings?status=pending')
        ->assertForbidden();
});

it('rejects an unknown sort or page', function (string $query) {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))
        ->getJson("/api/v1/store-owner/bookings?{$query}")
        ->assertUnprocessable();
})->with(['sort=urgency', 'page=0']);

it('seeds every Bookings page state through the real API, locally only', function () {
    $store = Store::factory()->create();
    foreach (['gcash' => '09171234567', 'maya' => '09181234567'] as $method => $account) {
        $store->paymentMethods()->firstOrCreate(['method' => $method], ['is_enabled' => true, 'account_identifier' => $account]);
    }
    // The two COD requests depend on store settings the owner chooses; turn them on here.
    $store->settings()->update(['deferred_cod_enabled' => true, 'max_deferred_cod_amount' => '1000.00', 'digital_cod_prefunding_enabled' => true, 'max_digital_cod_amount' => '1000.00', 'max_parcel_capacity' => 20]);
    $email = $store->owner->user->email;

    $this->artisan('bookings:dev-seed', ['email' => $email])->assertSuccessful();

    $this->withToken(bookingActor($store->owner->user));
    $pending = $this->getJson('/api/v1/store-owner/bookings?status=pending&sort=deadline')->assertOk();
    expect(collect($pending->json('data'))->pluck('booking_type')->all())->toBe(['on_demand', 'pre_scheduled', 'walk_in']);

    $payments = $this->getJson('/api/v1/store-owner/bookings?status=payment_required&sort=deadline')->assertOk();
    $references = collect($payments->json('data'))->map(fn (array $row) => collect($row['open_payment_references'])->map(fn (array $ref) => "{$ref['payment_method']}:{$ref['status']}")->all());
    expect($payments->json('meta.total'))->toBe(4)
        ->and($references->flatten()->sort()->values()->all())->toBe(['cash:cash_due', 'gcash:submitted', 'maya:submitted'])
        // #1046 in the mock: the request and the receipt are two different bookings.
        ->and(collect($pending->json('data'))->pluck('id')->intersect(collect($payments->json('data'))->pluck('id')))->toBeEmpty();
});

it('refuses to seed outside local or testing', function () {
    app()->detectEnvironment(fn () => 'production');

    $this->artisan('bookings:dev-seed', ['email' => 'owner@example.com'])->assertFailed();
});

it('lists only booking payments still open, never cash or refunds that belong elsewhere', function () {
    $store = Store::factory()->create();
    $booking = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(20)]);
    $open = pageReference($booking, ['purpose' => PaymentPurpose::ServiceFee]);
    pageReference($booking, ['status' => PaymentStatus::Superseded, 'payment_method' => PaymentMethod::Cash]);
    pageReference($booking, ['status' => PaymentStatus::CashDue, 'payment_method' => PaymentMethod::Cash, 'purpose' => PaymentPurpose::DeferredCodReimbursement]);
    pageReference($booking, ['purpose' => PaymentPurpose::Refund]);
    pageReference($booking, ['status' => PaymentStatus::Confirmed]);

    $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=payment_required')
        ->assertOk()
        ->assertJsonPath('data.0.open_payment_references.*.id', [$open->id]);
});

it('stops the deadline while a receipt holds the review, and sorts the paused booking after running ones', function () {
    $store = Store::factory()->create();
    $this->travelTo('2026-09-28 10:00:00');
    $paused = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->subMinutes(5), 'payment_review_paused_at' => now()->subMinutes(10), 'created_at' => now()->subHour()]);
    $running = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(25), 'created_at' => now()->subMinutes(5)]);

    $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=payment_required&sort=deadline')
        ->assertOk()
        ->assertJsonPath('data.*.id', [$running->id, $paused->id])
        ->assertJsonPath('data.1.payment_deadline_at', null)
        ->assertJsonPath('data.0.payment_deadline_at', $running->payment_due_at->toIso8601String());
});

it('reports what is still owed per method on a mixed cash and wallet booking', function () {
    $store = Store::factory()->create();
    $booking = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(20)]);
    PaymentObligation::factory()->for($booking)->create(['payment_method' => PaymentMethod::Cash, 'amount' => '25.00', 'parcel_id' => null]);
    $wallet = PaymentObligation::factory()->for($booking)->create(['payment_method' => PaymentMethod::Gcash, 'amount' => '650.00', 'parcel_id' => null]);
    PaymentAllocation::factory()->create(['payment_obligation_id' => $wallet->id, 'amount' => '600.00']);
    PaymentObligation::factory()->for($booking)->create(['payment_method' => PaymentMethod::Maya, 'amount' => '90.00', 'parcel_id' => null, 'voided_at' => now()]);
    PaymentObligation::factory()->for($booking)->create(['payment_method' => PaymentMethod::Maya, 'amount' => '40.00', 'parcel_id' => null, 'due_stage' => PaymentDueStage::AdjustmentResolution]);

    $this->withToken(bookingActor($store->owner->user))
        ->getJson('/api/v1/store-owner/bookings?status=payment_required')
        ->assertOk()
        ->assertJsonPath('data.0.payment_outstanding', [
            ['payment_method' => 'cash', 'amount' => '25.00'],
            ['payment_method' => 'gcash', 'amount' => '50.00'],
        ]);
});

it('gives a shopper the same fields for their own bookings only', function () {
    $store = Store::factory()->create();
    $mine = pageBooking($store, ['status' => BookingStatus::PaymentRequired, 'payment_due_at' => now()->addMinutes(20)]);
    $reference = pageReference($mine);
    pageReference(pageBooking($store, ['status' => BookingStatus::PaymentRequired]));

    $this->withToken(bookingActor($mine->shopper->user))
        ->getJson('/api/v1/bookings?sort=deadline')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.open_payment_references.*.id', [$reference->id])
        ->assertJsonPath('data.0.decision_requires_booking_qr', false)
        ->assertJsonPath('data.0.payment_deadline_at', $mine->payment_due_at->toIso8601String());
});

it('revokes its tokens and asks before seeding a database that is not SQLite', function () {
    $store = Store::factory()->create();
    $email = $store->owner->user->email;
    $this->artisan('bookings:dev-seed', ['email' => $email]);
    expect(PersonalAccessToken::query()->where('name', 'dev-seed')->count())->toBe(0);

    // The command refuses before it touches a connection; the default goes back before teardown does.
    config(['database.default' => 'mysql']);
    $this->artisan('bookings:dev-seed', ['email' => $email])
        ->expectsOutputToContain('not SQLite')
        ->assertFailed()
        ->run();
    config(['database.default' => 'sqlite']);
});
