<?php

use App\Models\Booking;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

function limitPaymentMethodsMigration(): object
{
    return require database_path('migrations/2026_10_15_000001_limit_payment_methods_to_cash_gcash_maya.php');
}

it('drops a store’s extra wallet rows and keeps cash, GCash and Maya', function () {
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567']);
    DB::table('store_payment_methods')->insert([
        'store_id' => $store->id, 'method' => 'shopeepay', 'is_enabled' => true,
        'created_at' => now(), 'updated_at' => now(),
    ]);

    limitPaymentMethodsMigration()->up();

    expect(DB::table('store_payment_methods')->where('store_id', $store->id)->orderBy('method')->pluck('method')->all())
        ->toBe(['cash', 'gcash']);
});

it('refuses to run while money is recorded under a dropped wallet, and deletes nothing', function () {
    $store = Store::factory()->create();
    DB::table('store_payment_methods')->insert([
        'store_id' => $store->id, 'method' => 'grabpay', 'is_enabled' => true,
        'created_at' => now(), 'updated_at' => now(),
    ]);
    $booking = Booking::factory()->create();
    DB::table('bookings')->where('id', $booking->id)->update(['payment_method' => 'grabpay']);

    expect(fn () => limitPaymentMethodsMigration()->up())
        ->toThrow(RuntimeException::class, 'bookings.payment_method');
    expect(DB::table('store_payment_methods')->where('method', 'grabpay')->exists())->toBeTrue();
});
