<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\User;
use App\Notifications\ProfileChangedByAdmin;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

function shopperAccount(array $attributes = []): User
{
    $user = User::factory()->shopper()->create($attributes);
    $user->shopperProfile()->create();

    return $user;
}

/** A Deferred COD the store already paid, due back from the shopper at `$due`. */
function owedCod(User $shopper, Store $store, string $amount, $due, DeferredCodStatus $status = DeferredCodStatus::PaidByStore): void
{
    $booking = Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed]);
    $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => $amount]);
    DeferredCodRecord::create(['parcel_id' => $parcel->id, 'cod_amount' => $amount, 'max_coverage' => $amount, 'status' => $status, 'requested_at' => now()->subDays(8), 'accepted_at' => now()->subDays(8), 'paid_by_store_at' => now()->subDays(8), 'reimbursement_due_at' => $due]);
}

it('keeps every new account route behind the administrator gate', function () {
    $shopper = shopperAccount();
    $this->getJson('/api/v1/admin/accounts/counts')->assertUnauthorized();
    $this->getJson('/api/v1/admin/accounts/export')->assertUnauthorized();
    $this->patchJson("/api/v1/admin/accounts/{$shopper->id}", [])->assertUnauthorized();
});

it('lists shoppers with bookings and overdue Deferred COD, filtered, searched and sorted', function () {
    $this->freezeSecond();
    $token = adminToken(administrator());
    $store = Store::factory()->create();
    $ella = shopperAccount(['first_name' => 'Ella', 'last_name' => 'Sison', 'created_at' => now()->subDays(3)]);
    $mia = shopperAccount(['first_name' => 'Mia', 'last_name' => 'Reyes', 'created_at' => now()->subDays(2)]);
    $kev = shopperAccount(['first_name' => 'Kevin', 'last_name' => 'Ong', 'email_verified_at' => null, 'created_at' => now()->subDay()]);
    $gone = shopperAccount(['first_name' => 'Zed', 'last_name' => 'Gone', 'is_active' => false, 'created_at' => now()]);
    User::factory()->storeOwner()->create(['first_name' => 'Owner']);
    owedCod($ella, $store, '800.00', now()->subDays(3));
    owedCod($ella, $store, '200.00', now()->subDay());
    owedCod($mia, $store, '650.00', now()->addDays(3));

    $names = fn (string $query) => collect($this->withToken($token)->getJson("/api/v1/admin/accounts?role=shopper{$query}")->assertOk()->json('data'))->pluck('first_name')->all();

    expect($names(''))->toBe(['Zed', 'Kevin', 'Mia', 'Ella'])
        ->and($names('&sort=oldest'))->toBe(['Ella', 'Mia', 'Kevin', 'Zed'])
        ->and($names('&sort=name'))->toBe(['Ella', 'Kevin', 'Mia', 'Zed'])
        ->and($names('&filter=active'))->toBe(['Kevin', 'Mia', 'Ella'])
        ->and($names('&filter=deactivated'))->toBe(['Zed'])
        ->and($names('&filter=not_verified'))->toBe(['Kevin'])
        ->and($names('&filter=cod_overdue'))->toBe(['Ella'])
        ->and($names('&search=sis'))->toBe(['Ella']);

    $this->withToken($token)->getJson('/api/v1/admin/accounts?role=shopper&filter=cod_overdue')
        ->assertJsonPath('data.0.bookings_count', 2)
        ->assertJsonPath('data.0.cod_overdue.amount', '1000.00')
        ->assertJsonPath('data.0.cod_overdue.since', now()->subDays(3)->startOfSecond()->toIso8601String());
    $this->withToken($token)->getJson("/api/v1/admin/accounts?role=shopper&search={$mia->email}")
        ->assertJsonPath('data.0.cod_overdue', null);
    $this->withToken($token)->getJson('/api/v1/admin/accounts?role=nonsense')->assertUnprocessable()->assertJsonValidationErrors('role');

    $this->withToken($token)->getJson('/api/v1/admin/accounts/counts?role=shopper')
        ->assertExactJson(['data' => ['all' => 4, 'active' => 3, 'not_verified' => 1, 'deactivated' => 1, 'cod_overdue' => ['count' => 1, 'amount' => '1000.00']]]);
});

it('exports picked shoppers with typed text never a formula', function () {
    $token = adminToken(administrator());
    $evil = shopperAccount(['first_name' => '=HYPERLINK("http://evil")']);
    shopperAccount(['first_name' => 'Other']);

    $response = $this->withToken($token)->get("/api/v1/admin/accounts/export?role=shopper&ids={$evil->id}")->assertOk();
    $zip = new ZipArchive;
    $zip->open($response->baseResponse->getFile()->getPathname());
    $sheet = (string) $zip->getFromName('xl/worksheets/sheet1.xml');
    $zip->close();

    expect($sheet)->toContain('AbotSari online shoppers')->toContain('=HYPERLINK(&quot;http://evil&quot;)')
        ->not->toContain('<f>')->not->toContain('<t>Other ')
        ->and($response->headers->get('content-disposition'))->toMatch('/shoppers-\d{4}-\d{2}-\d{2}\.xlsx/');
});

it('shows a shopper with activity, money owed and most-used stores', function () {
    $token = adminToken(administrator());
    $mia = shopperAccount(['first_name' => 'Mia']);
    $jm = Store::factory()->create(['name' => 'JM Sari-Sari']);
    $rosa = Store::factory()->create(['name' => 'Tindahan ni Rosa']);
    Booking::factory()->count(2)->create(['store_id' => $jm->id, 'shopper_profile_id' => $mia->shopperProfile->id, 'booking_type' => BookingType::WalkIn]);
    Booking::factory()->create(['store_id' => $rosa->id, 'shopper_profile_id' => $mia->shopperProfile->id, 'booking_type' => BookingType::OnDemand]);
    owedCod($mia, $jm, '650.00', now()->addDays(3));

    $this->withToken($token)->getJson("/api/v1/admin/accounts/{$mia->id}")
        ->assertOk()
        ->assertJsonPath('data.activity.bookings', 4)
        ->assertJsonPath('data.activity.completed', 1)
        ->assertJsonPath('data.activity.by_type.walk_in', 2)
        ->assertJsonPath('data.activity.money_owed.amount', '650.00')
        ->assertJsonPath('data.activity.money_owed.overdue', false)
        ->assertJsonPath('data.activity.money_owed.store.name', 'JM Sari-Sari')
        ->assertJsonPath('data.activity.top_stores.0.name', 'JM Sari-Sari')
        ->assertJsonPath('data.activity.top_stores.0.bookings', 3)
        ->assertJsonPath('data.profile_edits', [])
        ->assertJsonMissingPath('data.bookings_count');

    $owner = User::factory()->storeOwner()->create();
    $this->withToken($token)->getJson("/api/v1/admin/accounts/{$owner->id}")->assertOk()->assertJsonPath('data.activity', null);
});

it('edits a shopper profile, audits it and emails the shopper', function () {
    Notification::fake();
    $administrator = administrator(['first_name' => 'Liza', 'last_name' => 'Manalo']);
    $token = adminToken($administrator);
    $mia = shopperAccount(['first_name' => 'Mia', 'last_name' => 'Reyes', 'mobile_number' => '+639185550177']);
    $taken = shopperAccount(['mobile_number' => '+639175550142']);
    $edit = fn (User $account, array $body, string $key) => $this->withToken($token)->withHeader('Idempotency-Key', $key)
        ->patchJson("/api/v1/admin/accounts/{$account->id}", $body);
    $body = ['first_name' => 'Mia', 'last_name' => 'Reyes-Tan', 'mobile_number' => '0918 555 0177', 'reason' => 'Shopper emailed support.'];

    $edit($mia, ['mobile_number' => $taken->mobile_number, 'reason' => 'x'] + $body, 'bad')->assertUnprocessable()->assertJsonValidationErrors(['mobile_number', 'reason']);
    $edit($mia, $body, 'edit-1')->assertOk()
        ->assertJsonPath('data.name', 'Mia Reyes-Tan')
        ->assertJsonPath('data.mobile_number', '+639185550177')
        ->assertJsonPath('data.profile_edits.0.fields', ['last_name'])
        ->assertJsonPath('data.profile_edits.0.actor.name', 'Liza Manalo')
        ->assertJsonPath('data.profile_edits.0.reason', 'Shopper emailed support.');

    expect(AuditLog::query()->where('action', 'account.profile_updated')->sole()->metadata['before'])->toBe(['last_name' => 'Reyes']);
    Notification::assertSentTo($mia, ProfileChangedByAdmin::class, fn ($notification) => $notification->fields === ['last name']);

    $owner = User::factory()->storeOwner()->create();
    $edit($owner, array_merge($body, ['mobile_number' => '+639170000001']), 'edit-owner')->assertConflict()->assertJsonPath('errors.domain.0', 'ACCOUNT_NOT_EDITABLE');
    $edit($administrator, array_merge($body, ['mobile_number' => '+639170000002']), 'edit-admin')->assertConflict()->assertJsonPath('errors.domain.0', 'ADMINISTRATOR_MANAGED_BY_CONSOLE');
});

it('narrows admin bookings to one shopper by user_id', function () {
    $token = adminToken(administrator());
    $mia = shopperAccount();
    $ella = shopperAccount();
    $store = Store::factory()->create();
    $mine = Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $mia->shopperProfile->id]);
    Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $ella->shopperProfile->id]);

    $this->withToken($token)->getJson("/api/v1/admin/bookings?user_id={$mia->id}")->assertOk()
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $mine->id);
    $this->withToken($token)->getJson("/api/v1/admin/bookings?user_id={$store->owner->user_id}")->assertJsonCount(0, 'data');
});

it('counts what a wallet repayment really owes, conversion fee included', function () {
    $token = adminToken(administrator());
    $ella = shopperAccount();
    owedCod($ella, Store::factory()->create(), '800.00', now()->subDay());
    DeferredCodRecord::query()->update(['reimbursement_method' => 'gcash', 'digital_conversion_fee' => '16.00', 'digital_reimbursement_total' => '816.00']);

    $this->withToken($token)->getJson('/api/v1/admin/accounts?role=shopper&filter=cod_overdue')->assertJsonPath('data.0.cod_overdue.amount', '816.00');
    $this->withToken($token)->getJson("/api/v1/admin/accounts/{$ella->id}")->assertJsonPath('data.activity.money_owed.amount', '816.00')
        ->assertJsonPath('data.activity.money_owed.overdue', true);
    $this->withToken($token)->getJson('/api/v1/admin/attention')->assertJsonPath('data.deferred_cod_overdue.amount', '816.00');
});

it('refuses to deactivate a shopper who still owes Deferred COD, naming why', function () {
    $token = adminToken(administrator());
    $ella = shopperAccount();
    owedCod($ella, Store::factory()->create(), '800.00', now()->subDay());

    $this->withToken($token)->withHeader('Idempotency-Key', 'deact-1')
        ->postJson("/api/v1/admin/accounts/{$ella->id}/deactivate", ['reason' => 'Repeated no-shows.'])
        ->assertConflict()
        ->assertJsonPath('errors.domain.0', 'ACCOUNT_HAS_ACTIVE_OBLIGATIONS')
        ->assertJsonPath('errors.reasons', ['deferred_cod']);
    expect($ella->fresh()->is_active)->toBeTrue();

    $clean = shopperAccount();
    $this->withToken($token)->withHeader('Idempotency-Key', 'deact-2')
        ->postJson("/api/v1/admin/accounts/{$clean->id}/deactivate", ['reason' => 'Repeated no-shows.'])
        ->assertOk()->assertJsonPath('data.is_active', false)->assertJsonPath('data.status_history.0.to', 'inactive');
});
