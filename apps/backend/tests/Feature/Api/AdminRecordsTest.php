<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditPurchaseStatus;
use App\Models\Booking;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

const REC_CEBU = ['latitude' => 10.3157, 'longitude' => 123.8854];
const REC_QC = ['latitude' => 14.6760, 'longitude' => 121.0437];

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-10-31 01:42', 'UTC'));
    $this->token = adminToken(administrator());
});

function recShopper(): User
{
    $user = User::factory()->shopper()->create();
    $user->shopperProfile()->create();

    return $user;
}

function recGet($test, string $path)
{
    return $test->withToken($test->token)->getJson("/api/v1/admin/{$path}");
}

function recWorkbook($response): string
{
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $xml = (string) $zip->getFromName('xl/worksheets/sheet1.xml');
    $zip->close();

    return $xml;
}

it('keeps the record tables and their exports behind the gate and checks their filters', function () {
    $shopper = recShopper();
    $token = $shopper->createToken('shopper')->plainTextToken;
    foreach (['bookings', 'bookings/export', 'transactions', 'transactions/export', 'ratings', 'ratings/export', 'credit-purchases', 'credit-purchases/export'] as $path) {
        $this->withToken($token)->getJson("/api/v1/admin/{$path}")->assertForbidden();
    }
    app('auth')->forgetGuards();

    foreach ([
        'bookings?status=pending,lost' => 'status',
        'bookings?sort=name' => 'sort',
        'transactions?purpose=tips' => 'purpose',
        'transactions?status=paid' => 'status',
        'ratings?score=0' => 'score',
        'ratings?visibility=all' => 'visibility',
        'credit-purchases?status=done' => 'status',
        'bookings?from=2026-10-31T00:00' => 'from',
        'bookings?from=2025-01-01&to=2026-10-31' => 'to',
        'bookings?level=city&area=999999999' => 'area',
    ] as $query => $field) {
        recGet($this, $query)->assertUnprocessable()->assertJsonValidationErrors($field);
    }
});

it('filters, searches, sorts and scopes bookings by Manila days', function () {
    $cebu = Store::factory()->create(['name' => 'JM Sari-Sari', ...REC_CEBU]);
    $qc = Store::factory()->create(['name' => 'Kanto Store', ...REC_QC]);
    $shopper = recShopper();
    $profile = $shopper->shopperProfile->id;
    $late = Booking::factory()->create(['store_id' => $cebu->id, 'shopper_profile_id' => $profile, 'booking_type' => BookingType::OnDemand, 'created_at' => CarbonImmutable::parse('2026-10-30 16:30', 'UTC')]);
    $early = Booking::factory()->create(['store_id' => $cebu->id, 'shopper_profile_id' => $profile, 'status' => BookingStatus::Completed, 'created_at' => CarbonImmutable::parse('2026-10-30 15:30', 'UTC')]);
    $other = Booking::factory()->create(['store_id' => $qc->id, 'shopper_profile_id' => $profile, 'created_at' => CarbonImmutable::parse('2026-10-29 10:00', 'UTC')]);

    // 16:30 UTC on 30 Oct is already 31 Oct in Manila.
    expect(recGet($this, 'bookings?from=2026-10-31&to=2026-10-31')->json('data.*.id'))->toBe([$late->id])
        ->and(recGet($this, 'bookings?sort=oldest')->json('data.*.id'))->toBe([$late->id, $early->id, $other->id])
        ->and(recGet($this, 'bookings')->json('data.*.id'))->toBe([$other->id, $early->id, $late->id])
        ->and(recGet($this, 'bookings?status=completed,active')->json('data.*.id'))->toBe([$early->id])
        ->and(recGet($this, 'bookings?types=on_demand')->json('data.*.id'))->toBe([$late->id])
        ->and(recGet($this, 'bookings?search=kanto')->json('data.*.id'))->toBe([$other->id])
        ->and(recGet($this, "bookings?search={$early->id}")->json('data.*.id'))->toBe([$early->id])
        ->and(recGet($this, 'bookings?level=region&area=700000000')->json('data.*.id'))->toBe([$early->id, $late->id])
        ->and(recGet($this, "bookings?user_id={$shopper->id}&per_page=2")->json('meta.total'))->toBe(3);

    expect(recWorkbook($this->withToken($this->token)->get('/api/v1/admin/bookings/export?level=region&area=1300000000')->assertOk()))
        ->toContain('Kanto Store')->not->toContain('JM Sari-Sari')->not->toContain('<f>');
});

it('lists transactions one purpose a row, with their store, filtered and scoped', function () {
    $cebu = Store::factory()->create(['name' => 'JM Sari-Sari', ...REC_CEBU]);
    $qc = Store::factory()->create(['name' => 'Kanto Store', ...REC_QC]);
    $shopper = recShopper();
    $booking = Booking::factory()->create(['store_id' => $cebu->id, 'shopper_profile_id' => $shopper->shopperProfile->id]);
    $fee = $booking->paymentReferences()->create(['purpose' => 'service_fee', 'submitted_by_user_id' => $shopper->id, 'payment_method' => 'gcash', 'amount' => '60.00', 'currency' => 'PHP', 'status' => 'confirmed', 'submitted_at' => now()->subDay()]);
    $purchase = StoreCreditPurchase::factory()->create(['store_id' => $qc->id, 'status' => CreditPurchaseStatus::Confirmed]);
    $credit = $purchase->paymentReferences()->create(['purpose' => 'credit_purchase', 'submitted_by_user_id' => $qc->owner->user_id, 'payment_method' => 'gcash', 'amount' => '340.00', 'currency' => 'PHP', 'status' => 'confirmed', 'submitted_at' => now()]);

    $rows = collect(recGet($this, 'transactions')->assertOk()->json('data'))->keyBy('id');
    expect($rows[$fee->id]['store'])->toBe(['id' => $cebu->id, 'name' => 'JM Sari-Sari'])
        ->and($rows[$credit->id]['store'])->toBe(['id' => $qc->id, 'name' => 'Kanto Store'])
        ->and(recGet($this, 'transactions?purpose=credit_purchase')->json('data.*.id'))->toBe([$credit->id])
        ->and(recGet($this, 'transactions?sort=-amount')->json('data.*.id'))->toBe([$credit->id, $fee->id])
        ->and(recGet($this, 'transactions?search=jm sari')->json('data.*.id'))->toBe([$fee->id])
        ->and(recGet($this, 'transactions?level=region&area=1300000000')->json('data.*.id'))->toBe([$credit->id])
        // Credit purchases follow only the place and store status, as credit sales do.
        ->and(recGet($this, 'transactions?types=walk_in')->json('data.*.id'))->toBe([$credit->id])
        ->and(recGet($this, 'transactions?types=pre_scheduled&store_status=low_credit')->json('data'))->toBe([]);
});

it('filters ratings by score and visibility, and exports comments as typed text', function () {
    $store = Store::factory()->create(['name' => 'JM Sari-Sari', ...REC_CEBU]);
    $shopper = recShopper();
    $rate = fn (int $score, bool $visible, string $comment) => Rating::query()->create(['booking_id' => Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id])->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'store_id' => $store->id, 'score' => $score, 'comment' => $comment, 'is_visible' => $visible]);
    $low = $rate(1, false, '=HYPERLINK("http://evil")');
    $mid = $rate(3, true, 'Fine, a bit far');
    $high = $rate(5, true, 'Kept my parcel safe');

    expect(recGet($this, 'ratings?score=1,2')->json('data.*.id'))->toBe([$low->id])
        ->and(recGet($this, 'ratings?visibility=hidden')->json('data.*.id'))->toBe([$low->id])
        ->and(recGet($this, 'ratings?sort=-score')->json('data.*.id'))->toBe([$high->id, $mid->id, $low->id])
        ->and(recGet($this, 'ratings?search=parcel')->json('data.*.id'))->toBe([$high->id])
        ->and(recGet($this, "ratings?store_id={$store->id}&from=2026-10-31&to=2026-10-31&per_page=100")->json('meta.total'))->toBe(3)
        ->and(recGet($this, "ratings?user_id={$shopper->id}")->json('meta.total'))->toBe(3)
        ->and(recGet($this, 'ratings?user_id='.recShopper()->id)->json('data'))->toBe([]);

    expect(recWorkbook($this->withToken($this->token)->get('/api/v1/admin/ratings/export?score=1')->assertOk()))
        ->toContain('=HYPERLINK(&quot;http://evil&quot;)')->not->toContain('<f>')->not->toContain('Kept my parcel');
});

it('lists failed credit checkouts by when they started, with an export', function () {
    $store = Store::factory()->create(['name' => 'Bebot Mini Mart', ...REC_CEBU]);
    $old = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Failed, 'failed_at' => now()->subDays(10), 'created_at' => now()->subDays(10)]);
    $today = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Failed, 'failed_at' => now(), 'created_at' => now()]);
    StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Confirmed, 'amount' => '800.00']);

    expect(recGet($this, 'credit-purchases?status=failed')->json('data.*.id'))->toBe([$today->id, $old->id])
        ->and(recGet($this, 'credit-purchases?status=failed&from=2026-10-25&to=2026-10-31')->json('data.*.id'))->toBe([$today->id])
        ->and(recGet($this, 'credit-purchases?status=failed&sort=oldest')->json('data.0.created_at'))->not->toBeNull()
        ->and(recGet($this, 'credit-purchases?sort=-amount')->json('data.0.amount'))->toBe('800.00');

    expect(recWorkbook($this->withToken($this->token)->get('/api/v1/admin/credit-purchases/export?status=failed')->assertOk()))
        ->toContain('Bebot Mini Mart')->toContain('Failed')->not->toContain('<f>');
});
