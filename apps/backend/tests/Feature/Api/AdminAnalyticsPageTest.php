<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CourierSettlementStatus;
use App\Enums\CreditPurchaseStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\Geo\PsgcLocator;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

// Cebu City (Central Visayas) and Quezon City (NCR) pins.
const AN_CEBU = ['latitude' => 10.3157, 'longitude' => 123.8854];
const AN_QC = ['latitude' => 14.6760, 'longitude' => 121.0437];

beforeEach(function () {
    // Sat 31 Oct 2026, 9:42 AM in Manila.
    $this->travelTo(CarbonImmutable::parse('2026-10-31 01:42', 'UTC'));
    $this->token = adminToken(administrator());
});

function anManila(string $at): CarbonImmutable
{
    return CarbonImmutable::parse($at, 'Asia/Manila')->utc();
}

function anShopper(bool $active = true): User
{
    $user = User::factory()->shopper()->create(['is_active' => $active]);
    $user->shopperProfile()->create();

    return $user;
}

function anBooking(Store $store, User $shopper, string $at, array $attributes = []): Booking
{
    return Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'created_at' => anManila($at), ...$attributes]);
}

function anGet($test, string $path): array
{
    return $test->withToken($test->token)->getJson("/api/v1/admin/analytics/{$path}")->assertOk()->json('data');
}

it('keeps every analytics read behind the administrator gate and checks the filter bar', function () {
    $shopper = anShopper();
    $token = $shopper->createToken('shopper')->plainTextToken;
    foreach (['areas', 'space', 'ratings', 'findings', 'places', 'export'] as $endpoint) {
        $this->withToken($token)->getJson("/api/v1/admin/analytics/{$endpoint}")->assertForbidden();
    }
    app('auth')->forgetGuards();

    foreach ([
        'areas?level=city' => 'area',
        'areas?area=730600000' => 'level',
        'areas?level=province&area=730600000' => 'area',
        'areas?level=city&area=999999999' => 'area',
        'bookings?store_status=listed,closed' => 'store_status',
        'money?types=walk_in,courier' => 'types',
        'ratings?shopper_status=new' => 'shopper_status',
        'findings?from=2025-10-01&to=2026-10-02' => 'to',
        'places?search=a' => 'search',
    ] as $query => $field) {
        $this->withToken($this->token)->getJson("/api/v1/admin/analytics/{$query}")->assertUnprocessable()->assertJsonValidationErrors($field);
    }
    // 366 days, both ends counted, is the longest range.
    $this->withToken($this->token)->getJson('/api/v1/admin/analytics/bookings?from=2025-10-31&to=2026-10-31')->assertOk();
});

it('maps the network by region and drills to a barangay with its stores', function () {
    $cebu = Store::factory()->create(['name' => 'JM Sari-Sari', ...AN_CEBU]);
    $low = Store::factory()->create(['name' => 'Nanay Lita', ...AN_CEBU]);
    $low->settings()->update(['max_parcel_capacity' => 10, 'reserved_parcel_count' => 5]);
    Store::factory()->create(['listing_status' => StoreListingStatus::Inactive, ...AN_CEBU]);
    Store::factory()->create(AN_QC);
    Store::factory()->create(['application_status' => StoreApplicationStatus::PendingReview, ...AN_CEBU]);
    [$a, $b] = [anShopper(), anShopper()];
    anBooking($cebu, $a, '2026-10-20 10:00');
    anBooking($cebu, $a, '2026-10-21 10:00');
    anBooking($low, $b, '2026-10-22 10:00');
    anBooking($cebu, $b, '2026-09-25 10:00'); // the previous 30 days
    StoreCreditPurchase::factory()->create(['store_id' => $cebu->id, 'amount' => '340.00', 'status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => anManila('2026-10-10 10:00')]);

    $network = anGet($this, 'areas?from=2026-10-02&to=2026-10-31');
    $regions = collect($network['children'])->keyBy('code');
    expect($network['scope'])->toBe(['level' => 'network', 'code' => null, 'name' => 'Whole network', 'path' => []])
        ->and($network['child_level'])->toBe('region')
        ->and($regions)->toHaveCount(18)
        ->and($regions['700000000'])->toMatchArray(['name' => 'Central Visayas', 'stores' => 3, 'listed_stores' => 2, 'matching_stores' => 3, 'booked_shoppers' => 2, 'previous_booked_shoppers' => 1, 'credit_sales' => '340.00'])
        ->and($regions['1300000000']['stores'])->toBe(1)
        ->and($regions['100000000']['stores'])->toBe(0)
        ->and($network['totals'])->toMatchArray(['stores' => 4, 'listed_stores' => 3, 'booked_shoppers' => 2, 'credit_sales' => '340.00'])
        ->and($network['totals']['by_status'])->toBe(['listed' => 3, 'not_listed' => 1, 'low_credit' => 1, 'near_full' => 0]);

    $filtered = anGet($this, 'areas?from=2026-10-02&to=2026-10-31&store_status=low_credit');
    expect(collect($filtered['children'])->firstWhere('code', '700000000'))->toMatchArray(['stores' => 3, 'matching_stores' => 1, 'booked_shoppers' => 1])
        ->and($filtered['totals']['matching_stores'])->toBe(1)
        ->and($filtered['network']['stores'])->toBe(1);

    $city = anGet($this, 'areas?level=city&area=730600000');
    expect(array_column($city['scope']['path'], 'name'))->toBe(['Central Visayas', 'Cebu', 'Cebu City'])
        ->and($city['child_level'])->toBe('barangay')
        ->and($city['children'])->toHaveCount(80);

    $barangay = $cebu->fresh()->barangay_code;
    $street = anGet($this, "areas?level=barangay&area={$barangay}&store_status=low_credit");
    expect($street['child_level'])->toBe('store')
        ->and($street['children'])->toBe([])
        ->and(collect($street['stores'])->keyBy('name')['Nanay Lita'])->toMatchArray(['listed' => true, 'low_credit' => true, 'matches' => true, 'credits_available' => 5, 'bookings' => 1])
        ->and(collect($street['stores'])->keyBy('name')['JM Sari-Sari'])->toMatchArray(['matches' => false, 'bookings' => 2, 'latitude' => AN_CEBU['latitude']]);
});

it('counts bookings by day, type, weekday and stage, against the previous range', function () {
    $store = Store::factory()->create(AN_CEBU);
    $shopper = anShopper();
    $gone = anShopper(active: false);
    $at = '2026-10-25 23:30'; // a Sunday, late, in Manila
    $accepted = ['accepted_at' => now()];
    $paid = [...$accepted, 'activated_at' => now()];
    anBooking($store, $shopper, $at, ['booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Completed, ...$paid, 'completed_at' => now()]);
    anBooking($store, $shopper, $at, ['status' => BookingStatus::Active, ...$paid]);
    anBooking($store, $shopper, $at, ['status' => BookingStatus::PaymentRequired, ...$accepted]);
    anBooking($store, $shopper, $at, ['status' => BookingStatus::Cancelled, ...$accepted, 'cancelled_at' => now()]);
    anBooking($store, $shopper, $at, ['status' => BookingStatus::Declined, 'declined_at' => now()]);
    anBooking($store, $shopper, $at, ['booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Expired, 'expired_at' => now()]);
    anBooking($store, $shopper, $at, ['status' => BookingStatus::Pending]);
    anBooking($store, $gone, $at, ['booking_type' => BookingType::WalkIn, 'status' => BookingStatus::Cancelled, 'cancelled_at' => now()]);
    anBooking($store, $shopper, '2026-09-20 10:00');

    $data = anGet($this, 'bookings?from=2026-10-02&to=2026-10-31');
    expect($data)->toMatchArray(['total' => 8, 'previous_total' => 1, 'network_total' => 8])
        ->and($data['previous_range'])->toBe(['from' => '2026-09-02', 'to' => '2026-10-01'])
        ->and($data['by_day'])->toBe(['2026-10-25' => 8])
        ->and($data['by_day_by_type'])->toBe(['2026-10-25' => ['walk_in' => 1, 'pre_scheduled' => 5, 'on_demand' => 2]])
        ->and($data['by_weekday_by_type'][6])->toBe(['weekday' => 7, 'walk_in' => 1, 'pre_scheduled' => 5, 'on_demand' => 2])
        ->and($data['by_weekday_by_type'][0]['pre_scheduled'])->toBe(0)
        ->and($data['funnel'])->toBe([
            'requested' => 8, 'answered' => 5, 'accepted' => 4, 'paid' => 2, 'picked_up' => 1,
            'not_answered' => ['expired' => 1, 'waiting' => 1, 'other' => 1],
            'declined' => 1,
            'unpaid' => ['waiting_payment' => 1, 'cancelled' => 1],
            'after_paid' => ['active' => 1, 'not_picked_up' => 0],
        ])
        ->and($data['top_stores'][0])->toMatchArray(['id' => $store->id, 'bookings' => 8, 'previous_bookings' => 1])
        ->and($data['by_area']['700000000'])->toBe(['bookings' => 8, 'previous' => 1]);

    $narrow = anGet($this, 'bookings?from=2026-10-02&to=2026-10-31&types=on_demand,walk_in&shopper_status=active');
    expect($narrow['total'])->toBe(2)->and($narrow['by_type'])->toBe(['on_demand' => 2])->and($narrow['network_total'])->toBe(2);
});

it('keeps four kinds of money apart: by plan, store fees, COD paid and Deferred COD owed', function () {
    $store = Store::factory()->create(AN_CEBU);
    $elsewhere = Store::factory()->create(AN_QC);
    foreach ([['sakto', 'Sakto', '180.00'], ['suki', 'Suki', '340.00'], ['suki', 'Suki', '340.00']] as [$code, $name, $amount]) {
        StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'plan_code' => $code, 'plan_name' => $name, 'amount' => $amount, 'status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => anManila('2026-10-12 09:00')]);
    }
    StoreCreditPurchase::factory()->create(['store_id' => $elsewhere->id, 'amount' => '800.00', 'status' => CreditPurchaseStatus::Confirmed, 'confirmed_at' => anManila('2026-10-12 09:00')]);
    $shopper = anShopper();
    $booking = anBooking($store, $shopper, '2026-10-10 10:00', ['status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed]);
    // Paid; paid then refused later (still paid that day); refused before any payment (never paid).
    foreach ([[CourierSettlementStatus::Paid, '650.00', true], [CourierSettlementStatus::Refused, '150.00', true], [CourierSettlementStatus::Refused, '400.00', false]] as $i => [$status, $amount, $paid]) {
        $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'position' => $i + 1, 'status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => $amount]);
        CourierSettlement::query()->create(['parcel_id' => $parcel->id, 'status' => $status, 'funding_source' => 'prefunded_cash', 'effective_cod_amount' => $amount, 'paid_at' => $paid ? anManila('2026-10-11 15:00') : null]);
    }
    foreach ([[DeferredCodStatus::PaidByStore, now()->addDays(3), '500.00'], [DeferredCodStatus::PaidByStore, now()->subDay(), '300.00'], [DeferredCodStatus::Defaulted, now()->subDays(9), '200.00']] as $i => [$status, $due, $amount]) {
        $parcel = Parcel::factory()->create(['booking_id' => anBooking($store, $shopper, '2026-10-01 10:00')->id, 'status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => $amount]);
        DeferredCodRecord::create(['parcel_id' => $parcel->id, 'cod_amount' => $amount, 'max_coverage' => $amount, 'status' => $status, 'requested_at' => now()->subDays(10), 'accepted_at' => now()->subDays(10), 'paid_by_store_at' => now()->subDays(10), 'reimbursement_due_at' => $due]);
    }

    $money = anGet($this, 'money?from=2026-10-02&to=2026-10-31&level=region&area=700000000');
    expect($money['credit_sales'])->toMatchArray([
        'total' => '860.00', 'purchases' => 3,
        'by_day_by_plan' => ['2026-10-12' => ['sakto' => '180.00', 'suki' => '680.00']],
        'by_plan' => [['code' => 'suki', 'name' => 'Suki', 'purchases' => 2, 'total' => '680.00'], ['code' => 'sakto', 'name' => 'Sakto', 'purchases' => 1, 'total' => '180.00']],
    ])
        ->and($money['cod_handled'])->toBe(['total' => '800.00', 'parcels' => 2, 'by_day' => ['2026-10-11' => '800.00']])
        ->and($money['deferred_cod'])->toBe(['not_yet_due' => '500.00', 'overdue' => '300.00', 'defaulted' => '200.00', 'shoppers_late' => 1])
        ->and($money['store_fees'])->toHaveKeys(['total', 'service_fee', 'cod_conversion_fee', 'bookings', 'by_day']);

    expect(anGet($this, 'money?from=2026-10-02&to=2026-10-31')['credit_sales']['total'])->toBe('1660.00');
});

it('bands parcel space, counts stores by stage, and averages only visible ratings', function () {
    $full = Store::factory()->create(['name' => 'Full', ...AN_CEBU]);
    $full->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 7, 'reserved_parcel_count' => 2]);
    $half = Store::factory()->create(['name' => 'Half', ...AN_CEBU]);
    $half->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 5, 'reserved_parcel_count' => 0]);
    $quiet = Store::factory()->create(['name' => 'Quiet', ...AN_CEBU]);
    $quiet->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 1, 'reserved_parcel_count' => 0]);
    Store::factory()->create(['application_status' => StoreApplicationStatus::ChangesRequested, ...AN_CEBU]);
    Store::factory()->create(['listing_status' => StoreListingStatus::Inactive, ...AN_CEBU]);

    $space = anGet($this, 'space?level=region&area=700000000');
    expect($space['capacity'])->toBe(['maximum' => 30, 'reserved' => 2, 'held' => 13])
        ->and($space['bands'])->toBe(['ninety' => 1, 'seventy_five' => 0, 'fifty' => 1, 'under_fifty' => 1, 'unset' => 0])
        ->and(array_column($space['stores'], 'name'))->toBe(['Full', 'Half', 'Quiet'])
        ->and($space['stages'])->toBe(['pending_review' => 0, 'changes_requested' => 1, 'listed' => 3, 'not_listed' => 1]);

    $shopper = anShopper();
    foreach ([[5, true], [4, true], [1, true], [2, false], [1, false]] as [$score, $visible]) {
        Rating::query()->create(['booking_id' => anBooking($half, $shopper, '2026-10-20 10:00')->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $half->id, 'score' => $score, 'comment' => 'ok', 'is_visible' => $visible]);
    }
    // A glowing rating from before the period changes neither average.
    $old = Rating::query()->create(['booking_id' => anBooking($half, $shopper, '2026-09-10 10:00')->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $half->id, 'score' => 5, 'comment' => 'old', 'is_visible' => true]);
    $old->forceFill(['created_at' => anManila('2026-09-10 10:00')])->save();
    $ratings = anGet($this, 'ratings?from=2026-10-02&to=2026-10-31');
    expect($ratings)->toMatchArray(['total' => 5, 'visible' => 3, 'hidden' => 2, 'average' => 3.33, 'low' => 3])
        ->and($ratings['by_score'])->toBe(['1' => 2, '2' => 1, '3' => 0, '4' => 1, '5' => 1])
        ->and($ratings['most_low'][0])->toMatchArray(['id' => $half->id, 'low' => 3, 'listed' => true, 'average' => 3.33]);
});

it('finds near-full stores, unanswered On-Demand, the fastest-growing type and low credits', function () {
    $store = Store::factory()->create(['name' => 'Tindahan ni Rosa', ...AN_CEBU]);
    $store->settings()->update(['max_parcel_capacity' => 10, 'current_parcel_count' => 5, 'reserved_parcel_count' => 5]);
    $shopper = anShopper();
    foreach (range(1, 3) as $i) {
        anBooking($store, $shopper, "2026-10-1{$i} 10:00", ['booking_type' => BookingType::OnDemand, 'status' => BookingStatus::Expired, 'expired_at' => now()]);
    }
    foreach (range(1, 10) as $i) {
        anBooking($store, $shopper, '2026-09-20 10:00', ['booking_type' => BookingType::WalkIn]);
    }
    foreach (range(1, 12) as $i) {
        anBooking($store, $shopper, '2026-10-20 10:00', ['booking_type' => BookingType::WalkIn]);
    }

    $findings = collect(anGet($this, 'findings?from=2026-10-02&to=2026-10-31')['findings'])->keyBy('key');
    expect($findings->keys()->all())->toBe(['near_full', 'unanswered_on_demand', 'fastest_growing_type', 'low_credit'])
        ->and($findings['near_full']['stores'][0])->toMatchArray(['name' => 'Tindahan ni Rosa', 'percent' => 100])
        ->and($findings['unanswered_on_demand']['count'])->toBe(3)
        ->and($findings['fastest_growing_type'])->toMatchArray(['type' => 'walk_in', 'count' => 12, 'change_pct' => 20.0])
        ->and($findings['low_credit']['stores'][0]['credits'])->toBe(5);

    // Two unanswered requests stay quiet.
    expect(collect(anGet($this, 'findings?from=2026-10-12&to=2026-10-31')['findings'])->pluck('key'))->not->toContain('unanswered_on_demand');
});

it('finds places by name and lists a place\'s children with their stores', function () {
    Store::factory()->count(2)->create(AN_CEBU);
    $barangay = app(PsgcLocator::class)->place(AN_CEBU['latitude'], AN_CEBU['longitude'])['barangay_code'];

    $hit = collect(anGet($this, 'places?search=Cebu City'))->firstWhere('code', '730600000');
    expect($hit)->toBe(['level' => 'city', 'code' => '730600000', 'name' => 'Cebu City', 'path' => 'Cebu, Central Visayas', 'stores' => 2]);

    $children = collect(anGet($this, 'places?level=city&area=730600000'));
    expect($children)->toHaveCount(80)
        ->and($children->firstWhere('code', $barangay))->toMatchArray(['level' => 'barangay', 'stores' => 2])
        ->and(collect(anGet($this, 'places'))->firstWhere('code', '700000000')['stores'])->toBe(2)
        ->and(anGet($this, "places?level=barangay&area={$barangay}"))->toBe([]);
});

it('exports the view as a workbook with typed text, never a formula', function () {
    Store::factory()->create(['name' => '=HYPERLINK("http://evil")', ...AN_CEBU]);

    $response = $this->withToken($this->token)->get('/api/v1/admin/analytics/export?from=2026-10-02&to=2026-10-31&level=region&area=700000000')->assertOk();
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $sheets = '';
    for ($i = 1; $i <= $zip->numFiles; $i++) {
        $sheets .= (string) $zip->getFromName("xl/worksheets/sheet{$i}.xml");
    }
    $zip->close();

    expect($sheets)->toContain('=HYPERLINK(&quot;http://evil&quot;)')->toContain('Never added to the other money sheets')->not->toContain('<f>')
        ->and($response->headers->get('content-disposition'))->toContain('analytics-2026-10-02-to-2026-10-31.xlsx');
});
