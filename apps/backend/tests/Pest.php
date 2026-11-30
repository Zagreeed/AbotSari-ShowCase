<?php

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
 // ->use(RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

function something()
{
    // ..
}

function bookingActor(User $user): string
{
    app('auth')->forgetGuards();

    return $user->createToken('test')->plainTextToken;
}

function administrator(array $attributes = []): User
{
    $user = User::factory()->administrator()->create($attributes);
    $user->administratorProfile()->create(['mfa_required' => true]);

    return $user;
}

function adminToken(User $administrator): string
{
    app('auth')->forgetGuards();

    return $administrator->createToken('admin-test', ['admin'], now()->addHours(8))->plainTextToken;
}

/**
 * On-Demand and Pre-Scheduled are paid online, so the shared payload helpers move with the booking
 * type and make sure the store can actually receive that transfer. Existing rows are left alone: a
 * test that deliberately disables or unsets a wallet keeps the state it asked for.
 */
function serviceFeeMethodFor(Store $store, string $type): string
{
    if ($type === 'walk_in') {
        return 'cash';
    }
    $store->paymentMethods()->firstOrCreate(['method' => 'gcash'], ['is_enabled' => true, 'account_identifier' => '09171234567']);
    $store->unsetRelation('paymentMethods');

    return 'gcash';
}

/** Activates a remote booking the way its shopper does: one GCash transfer submitted, then confirmed by the owner. */
function payOnline(User $shopper, User $owner, int $bookingId, string $key): void
{
    $reference = test()->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', "{$key}-submit")
        ->postJson("/api/v1/bookings/{$bookingId}/payment-references", ['payment_method' => 'gcash', 'external_reference' => strtoupper("GCASH-{$key}")])
        ->assertCreated()->json('data.id');
    test()->withToken(bookingActor($owner))->withHeader('Idempotency-Key', "{$key}-confirm")
        ->postJson("/api/v1/store-owner/payment-references/{$reference}/confirm")->assertOk();
}

function bookingPayload(Store $store, string $type = 'pre_scheduled'): array
{
    return [
        'store_id' => $store->id,
        'booking_type' => $type,
        'service_fee_payment_method' => serviceFeeMethodFor($store, $type),
        'notes' => '  Please handle carefully.  ',
        'terms_version' => 'v1',
        'parcels' => [[
            'courier_name' => '  LBC  ',
            'tracking_number' => '  ABC-123  ',
            'description' => '  Books  ',
            'size_category' => 'small', 'content_category' => 'other',
            'is_cod' => false,
            'deferred_cod_requested' => false,
            ...($type === 'pre_scheduled' ? ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()] : []),
        ]],
    ];
}

function bulkPayload(Store $store, string $type = 'walk_in'): array
{
    $schedule = $type === 'pre_scheduled' ? ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()] : [];

    return [
        'store_id' => $store->id,
        'booking_type' => $type,
        'service_fee_payment_method' => serviceFeeMethodFor($store, $type),
        'terms_version' => 'v1',
        'parcels' => [
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => false, ...$schedule],
            ['size_category' => 'medium', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => false, ...$schedule],
            ['size_category' => 'small', 'content_category' => 'other', 'is_cod' => false, 'deferred_cod_requested' => false, ...$schedule],
        ],
    ];
}
