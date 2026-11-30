<?php

use App\Enums\BookingStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function profileShopper(array $attributes = []): User
{
    $user = User::factory()->shopper()->create($attributes);
    $user->shopperProfile()->create();

    return $user;
}

it('sends the name parts the edit form prefills from, and the counter name', function () {
    $user = profileShopper(['first_name' => 'Maria', 'last_name' => 'Santos']);

    $this->withToken(bookingActor($user))->getJson('/api/v1/me')->assertOk()
        ->assertJsonPath('data.first_name', 'Maria')
        ->assertJsonPath('data.last_name', 'Santos')
        ->assertJsonPath('data.name', 'Maria Santos')
        ->assertJsonPath('data.shopper_profile.display_name', 'Maria S.');
});

it('saves profile details and returns the new counter name', function () {
    $user = profileShopper(['first_name' => 'Maria', 'last_name' => 'Santos']);

    $this->withToken(bookingActor($user))->patchJson('/api/v1/me', [
        'first_name' => 'Ana', 'last_name' => 'Reyes', 'mobile_number' => '09171234567',
    ])->assertOk()
        ->assertJsonPath('data.first_name', 'Ana')
        ->assertJsonPath('data.mobile_number', '+639171234567')
        ->assertJsonPath('data.shopper_profile.display_name', 'Ana R.');

    expect($user->fresh()->last_name)->toBe('Reyes');
});

it('rejects invalid profile details with field errors and changes nothing', function (array $body, string $field) {
    $user = profileShopper(['first_name' => 'Maria']);
    User::factory()->create(['mobile_number' => '+639170000001']);

    $this->withToken(bookingActor($user))->patchJson('/api/v1/me', $body + [
        'first_name' => 'Ana', 'last_name' => 'Reyes', 'mobile_number' => '+639171234567',
    ])->assertUnprocessable()->assertJsonValidationErrors($field);

    expect($user->fresh()->first_name)->toBe('Maria');
})->with([
    'blank first name' => [['first_name' => ''], 'first_name'],
    'long last name' => [['last_name' => str_repeat('a', 101)], 'last_name'],
    'bad mobile' => [['mobile_number' => '12345'], 'mobile_number'],
    "another user's mobile" => [['mobile_number' => '+639170000001'], 'mobile_number'],
]);

it('refuses profile reads and saves without a session', function () {
    $this->getJson('/api/v1/me')->assertUnauthorized();
    $this->patchJson('/api/v1/me', ['first_name' => 'Ana'])->assertUnauthorized();
});

it('counts only this shopper\'s completed pickups', function () {
    $user = profileShopper();
    $other = profileShopper();
    $store = Store::factory()->create(['name' => 'Tindahan ni Rosa']);
    Booking::factory()->count(3)->create(['shopper_profile_id' => $user->shopperProfile->id, 'store_id' => $store->id, 'status' => BookingStatus::Completed]);
    Booking::factory()->create(['shopper_profile_id' => $user->shopperProfile->id, 'store_id' => $store->id, 'status' => BookingStatus::Cancelled]);
    Booking::factory()->count(2)->create(['shopper_profile_id' => $other->shopperProfile->id, 'store_id' => $store->id, 'status' => BookingStatus::Completed]);

    $this->withToken(bookingActor($user))->getJson('/api/v1/transactions?status=completed&per_page=2')->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.store.name', 'Tindahan ni Rosa');
});

it('refuses the pickup history to a store owner', function () {
    $owner = User::factory()->storeOwner()->create();

    $this->withToken(bookingActor($owner))->getJson('/api/v1/transactions?status=completed')->assertForbidden();
});

it('names each reason a shopper cannot close their account yet', function (Closure $arrange, string $reason) {
    $user = profileShopper();
    $arrange(Booking::factory()->create(['shopper_profile_id' => $user->shopperProfile->id]));
    $token = bookingActor($user);

    $this->withToken($token)->postJson('/api/v1/me/deactivate')->assertConflict()
        ->assertJsonPath('errors.domain', ['ACCOUNT_DEACTIVATION_BLOCKED'])
        ->assertJsonPath('errors.reasons', [$reason]);

    expect($user->fresh()->is_active)->toBeTrue()
        ->and($user->tokens()->count())->toBe(1);
})->with([
    'unfinished booking' => [fn (Booking $booking) => $booking->update(['status' => BookingStatus::Active, 'payment_status' => PaymentStatus::Confirmed]), 'non_terminal_bookings'],
    'held parcel' => [function (Booking $booking) {
        $booking->update(['status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed]);
        Parcel::factory()->create(['booking_id' => $booking->id, 'status' => ParcelStatus::Received]);
    }, 'held_parcels'],
    'unconfirmed payment' => [fn (Booking $booking) => $booking->update(['status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::CashDue]), 'unpaid_payments'],
    'open deferred COD' => [function (Booking $booking) {
        $booking->update(['status' => BookingStatus::Completed, 'payment_status' => PaymentStatus::Confirmed]);
        $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'status' => ParcelStatus::Claimed, 'is_cod' => true, 'cod_amount' => '500.00']);
        DeferredCodRecord::create(['parcel_id' => $parcel->id, 'cod_amount' => '500.00', 'max_coverage' => '500.00', 'status' => DeferredCodStatus::Pending, 'requested_at' => now()]);
    }, 'deferred_cod'],
]);

it('closes a clear account, ends its sessions, and leaves other accounts signed in', function () {
    $user = profileShopper();
    $token = bookingActor($user);
    $user->createToken('tablet');
    $other = profileShopper();
    $otherToken = bookingActor($other);

    $this->withToken($token)->postJson('/api/v1/me/deactivate')->assertOk();

    expect($user->fresh()->is_active)->toBeFalse()
        ->and($user->tokens()->count())->toBe(0)
        ->and($other->tokens()->count())->toBe(1);
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
    app('auth')->forgetGuards();
    $this->withToken($otherToken)->getJson('/api/v1/me')->assertOk();
});

it('logs out every phone of this account only', function () {
    $user = profileShopper();
    $token = bookingActor($user);
    $user->createToken('tablet');
    $other = profileShopper();
    bookingActor($other);

    $this->withToken($token)->postJson('/api/v1/auth/logout-all')->assertOk();

    expect($user->tokens()->count())->toBe(0)
        ->and($other->tokens()->count())->toBe(1);
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
});
