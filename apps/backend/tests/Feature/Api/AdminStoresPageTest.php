<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditLedgerEntryType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** Spends credits so the factory's 10 drop to what the test needs. */
function spendCredits(Store $store, int $credits): void
{
    $store->creditLedgerEntries()->create([
        'entry_type' => CreditLedgerEntryType::ParcelDebit, 'delta' => -$credits,
        'source_key' => "test-debit:{$store->id}:".uniqid(), 'occurred_at' => now(),
    ]);
}

function xlsxSheet($response, int $sheet = 1): string
{
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $xml = (string) $zip->getFromName("xl/worksheets/sheet{$sheet}.xml");
    $zip->close();

    return $xml;
}

it('keeps every new store route behind the administrator gate', function () {
    $store = Store::factory()->create();
    foreach (['/stores', '/stores/counts', '/stores/cities', '/stores/export', "/stores/{$store->id}/analytics", "/stores/{$store->id}/credit-ledger"] as $path) {
        $this->getJson("/api/v1/admin{$path}")->assertUnauthorized();
    }
    $this->patchJson("/api/v1/admin/stores/{$store->id}", [])->assertUnauthorized();
    $this->postJson("/api/v1/admin/stores/{$store->id}/credit-adjustments", [])->assertUnauthorized();

    // Signed in, but not as an administrator: the PII exports and the mutations stay shut.
    $token = bookingActor($store->owner->user);
    foreach (['/stores/export', '/stores/counts', "/stores/{$store->id}/credit-ledger", "/stores/{$store->id}/analytics/export?sections=bookings", '/accounts/export', '/accounts/counts'] as $path) {
        $this->withToken($token)->getJson("/api/v1/admin{$path}")->assertForbidden();
    }
    $this->withToken($token)->withHeader('Idempotency-Key', 'k1')->patchJson("/api/v1/admin/stores/{$store->id}", [])->assertForbidden();
    $this->withToken($token)->withHeader('Idempotency-Key', 'k2')->postJson("/api/v1/admin/stores/{$store->id}/credit-adjustments", [])->assertForbidden();
    $this->withToken($token)->withHeader('Idempotency-Key', 'k3')->patchJson("/api/v1/admin/accounts/{$store->owner->user->id}", [])->assertForbidden();
});

it('lists network stores with credits and rating, filters, searches and sorts them', function () {
    $token = adminToken(administrator());
    $low = Store::factory()->create(['name' => 'Bebot Mini Mart', 'city' => 'Cebu City']);
    spendCredits($low, 6);
    $full = Store::factory()->create(['name' => 'Aling Nena', 'city' => 'Mandaue City']);
    $full->settings()->update(['current_parcel_count' => 4, 'reserved_parcel_count' => 1]);
    $off = Store::factory()->create(['name' => 'Dodong Variety', 'listing_status' => StoreListingStatus::Inactive, 'city' => 'Cebu City']);
    Store::factory()->create(['name' => 'Pending Store', 'application_status' => StoreApplicationStatus::PendingReview, 'listing_status' => StoreListingStatus::Inactive]);
    $low->ratings()->create(['booking_id' => Booking::factory()->create(['store_id' => $low->id])->id, 'shopper_profile_id' => Booking::query()->latest('id')->first()->shopper_profile_id, 'score' => 4, 'is_visible' => true]);

    $names = fn (string $query) => collect($this->withToken($token)->getJson("/api/v1/admin/stores{$query}")->assertOk()->json('data'))->pluck('name')->all();

    expect($names(''))->toBe(['Aling Nena', 'Bebot Mini Mart', 'Dodong Variety'])
        ->and($names('?sort=-name'))->toBe(['Dodong Variety', 'Bebot Mini Mart', 'Aling Nena'])
        ->and($names('?filter=listed'))->toBe(['Aling Nena', 'Bebot Mini Mart'])
        ->and($names('?filter=not_listed'))->toBe(['Dodong Variety'])
        ->and($names('?filter=low_credit'))->toBe(['Bebot Mini Mart'])
        ->and($names('?filter=near_full'))->toBe(['Aling Nena'])
        ->and($names('?city=Cebu%20City'))->toBe(['Bebot Mini Mart', 'Dodong Variety'])
        ->and($names('?search=bebot'))->toBe(['Bebot Mini Mart'])
        ->and($names('?search=%25'))->toBe([])
        ->and($names('?sort=credits')[0])->toBe('Bebot Mini Mart');

    $this->withToken($token)->getJson('/api/v1/admin/stores?search=bebot')
        ->assertJsonPath('data.0.credits', ['balance' => 4, 'reserved' => 0, 'available' => 4])
        ->assertJsonPath('data.0.ratings_avg', 4)
        ->assertJsonPath('data.0.capacity.maximum', 5);
    $this->withToken($token)->getJson('/api/v1/admin/stores?filter=nonsense')->assertUnprocessable()->assertJsonValidationErrors('filter');

    $this->withToken($token)->getJson('/api/v1/admin/stores/counts')
        ->assertExactJson(['data' => ['all' => 3, 'listed' => 2, 'not_listed' => 1, 'low_credit' => 1, 'near_full' => 1]]);
    $this->withToken($token)->getJson('/api/v1/admin/stores/cities')
        ->assertExactJson(['data' => ['Cebu City', 'Mandaue City']]);
    $this->withToken($token)->getJson('/api/v1/admin/attention')->assertJsonPath('data.low_credit_stores.count', 1);
});

it('exports the filtered or picked stores with owner text never a formula', function () {
    $token = adminToken(administrator());
    $evil = Store::factory()->create(['name' => '=HYPERLINK("http://evil")']);
    $other = Store::factory()->create(['name' => 'Other Store']);

    $response = $this->withToken($token)->get("/api/v1/admin/stores/export?ids={$evil->id}")
        ->assertOk()->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    $sheet = xlsxSheet($response);

    expect($sheet)->toContain('AbotSari stores')
        ->toContain('<is><t>=HYPERLINK(&quot;http://evil&quot;)</t></is>')
        ->not->toContain('<f>')
        ->not->toContain('Other Store')
        ->toContain('<autoFilter ref="A4:R5"')
        ->and($response->headers->get('content-disposition'))->toMatch('/stores-\d{4}-\d{2}-\d{2}\.xlsx/');
    expect($other->exists)->toBeTrue();
});

it('shows a store with its listing history and per-store analytics', function () {
    $administrator = administrator(['first_name' => 'Liza', 'last_name' => 'Manalo']);
    $token = adminToken($administrator);
    $store = Store::factory()->create();
    Booking::factory()->count(2)->create(['store_id' => $store->id, 'booking_type' => BookingType::WalkIn, 'status' => BookingStatus::Completed]);
    Booking::factory()->create(['store_id' => $store->id, 'created_at' => now()->subDays(40)]);
    spendCredits($store, 2);

    $this->withToken($token)->withHeader('Idempotency-Key', 'off-1')
        ->postJson("/api/v1/admin/stores/{$store->id}/deactivate", ['reason' => 'Owner asked to pause.'])->assertOk();
    $this->withToken($token)->getJson("/api/v1/admin/stores/{$store->id}")
        ->assertOk()
        ->assertJsonPath('data.listing_status', 'inactive')
        ->assertJsonPath('data.owner.mobile_number', $store->owner->user->mobile_number)
        ->assertJsonPath('data.status_history.0.type', 'listing')
        ->assertJsonPath('data.status_history.0.reason', 'Owner asked to pause.')
        ->assertJsonPath('data.status_history.0.actor.name', 'Liza Manalo');

    $this->withToken($token)->getJson("/api/v1/admin/stores/{$store->id}/analytics")
        ->assertOk()
        ->assertJsonPath('data.bookings.total', 2)
        ->assertJsonPath('data.bookings.previous_total', 1)
        ->assertJsonPath('data.bookings.by_type.walk_in', 2)
        ->assertJsonPath('data.store_fees.total', '0.00')
        ->assertJsonPath('data.credits.adjustment_credit', 10)
        ->assertJsonPath('data.credits.parcel_debit', -2);
});

it('adds credits as a ledger adjustment once per key, with audit and owner notice', function () {
    $administrator = administrator(['first_name' => 'Liza', 'last_name' => 'Manalo']);
    $token = adminToken($administrator);
    $store = Store::factory()->create();
    $add = fn (array $body, string $key = 'credits-1') => $this->withToken($token)->withHeader('Idempotency-Key', $key)
        ->postJson("/api/v1/admin/stores/{$store->id}/credit-adjustments", $body);

    $add(['credits' => 0, 'why' => 'goodwill', 'reason' => 'Ok'])->assertUnprocessable()->assertJsonValidationErrors(['credits', 'reason']);
    $add(['credits' => 501, 'why' => 'gift', 'reason' => 'Too many'])->assertUnprocessable()->assertJsonValidationErrors(['credits', 'why']);

    $body = ['credits' => 20, 'why' => 'fix_mistake', 'reason' => 'Two parcels were charged twice.'];
    $add($body)->assertOk()->assertJsonPath('data.credits.balance', 30);
    $add($body)->assertOk()->assertJsonPath('data.credits.balance', 30);
    $add(['credits' => 21] + $body)->assertConflict()->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');

    expect(StoreCreditLedgerEntry::query()->where('store_id', $store->id)->where('entry_type', CreditLedgerEntryType::AdjustmentCredit)->where('actor_user_id', $administrator->id)->count())->toBe(1)
        ->and(AuditLog::query()->where('action', 'store_credits.adjusted')->value('metadata'))->toBe(['credits' => 20, 'why' => 'fix_mistake', 'reason' => 'Two parcels were charged twice.'])
        ->and($store->owner->user->notifications()->where('type', 'store_credits.adjusted')->count())->toBe(1);

    $this->withToken($token)->getJson("/api/v1/admin/stores/{$store->id}/credit-ledger")
        ->assertOk()
        ->assertJsonPath('data.0.entry_type', 'adjustment_credit')
        ->assertJsonPath('data.0.delta', 20)
        ->assertJsonPath('data.0.why', 'fix_mistake')
        ->assertJsonPath('data.0.actor.name', 'Liza Manalo');

    $off = Store::factory()->create(['application_status' => StoreApplicationStatus::Inactive, 'listing_status' => StoreListingStatus::Inactive]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'credits-off')
        ->postJson("/api/v1/admin/stores/{$off->id}/credit-adjustments", $body)
        ->assertConflict()->assertJsonPath('errors.domain.0', 'STORE_CREDITS_NOT_ADJUSTABLE');
});

it('edits the store profile with an audit entry and leaves the pin alone', function () {
    $token = adminToken(administrator());
    $store = Store::factory()->create(['name' => 'JM Sari-Sari']);
    $region = $store->region_code;
    $edit = fn (array $body) => $this->withToken($token)->withHeader('Idempotency-Key', 'edit-'.md5(json_encode($body)))
        ->patchJson("/api/v1/admin/stores/{$store->id}", $body);
    $body = ['name' => 'JM Sari-Sari Lahug', 'address' => $store->address, 'barangay' => $store->barangay, 'city' => $store->city, 'reason' => 'Owner asked by phone.'];

    $edit(['latitude' => 1] + array_merge($body, ['name' => '', 'reason' => 'no']))->assertUnprocessable()->assertJsonValidationErrors(['name', 'reason']);
    $edit($body)->assertOk()->assertJsonPath('data.name', 'JM Sari-Sari Lahug');

    $audit = AuditLog::query()->where('action', 'store.profile_updated')->sole();
    expect($audit->metadata)->toBe(['fields' => ['name'], 'before' => ['name' => 'JM Sari-Sari'], 'after' => ['name' => 'JM Sari-Sari Lahug'], 'reason' => 'Owner asked by phone.'])
        ->and($store->fresh()->region_code)->toBe($region);
});

it('lists an already listed store again without a second history entry', function () {
    $token = adminToken(administrator());
    $store = Store::factory()->create();

    $this->withToken($token)->withHeader('Idempotency-Key', 'list-1')
        ->postJson("/api/v1/admin/stores/{$store->id}/reactivate", ['reason' => 'Already listed.'])->assertOk();
    expect($store->statusHistories()->count())->toBe(0);

    $off = Store::factory()->create(['application_status' => StoreApplicationStatus::Inactive, 'listing_status' => StoreListingStatus::Inactive]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'list-2')
        ->postJson("/api/v1/admin/stores/{$off->id}/reactivate", ['reason' => 'Bring it back.'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'STORE_LISTING_NOT_ACTIVATABLE');
});

it('exports one store analytics with the owner only when asked', function () {
    $token = adminToken(administrator());
    $store = Store::factory()->create();
    Booking::factory()->create(['store_id' => $store->id]);
    $owner = $store->owner->user;

    $this->withToken($token)->get("/api/v1/admin/stores/{$store->id}/analytics/export?sections=owner")
        ->assertUnprocessable();
    $plain = $this->withToken($token)->get("/api/v1/admin/stores/{$store->id}/analytics/export?sections=bookings,credits")->assertOk();
    $withOwner = $this->withToken($token)->get("/api/v1/admin/stores/{$store->id}/analytics/export?sections=bookings,owner")->assertOk();

    expect(xlsxSheet($plain))->toContain('Booking #')->not->toContain($owner->email)
        ->and(xlsxSheet($plain, 2))->toContain('Added by head office')
        ->and(xlsxSheet($withOwner))->toContain($owner->email);
});
