<?php

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\CreditPlan;
use App\Models\Rating;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/** Row count of every table, so one comparison catches a forgotten table and a deleted real row alike. */
function demoTableCounts(): array
{
    return collect(Schema::getTableListing(schemaQualified: false))
        ->reject(fn (string $table): bool => in_array($table, ['migrations', 'cache', 'cache_locks', 'jobs'], true))
        ->mapWithKeys(fn (string $table): array => [$table => DB::table($table)->count()])->sort()->all();
}

it('seeds a demo history through the real flows and removes every row of it', function () {
    Storage::fake('local');
    config(['private-files.driver' => 'local']);
    administrator();
    // The packs are permanent configuration: created up front so the snapshot below already holds them.
    foreach ([['sakto', 'Sakto', 15, '99.00'], ['suki', 'Suki', 35, '199.00'], ['bossing', 'Bossing', 80, '399.00']] as [$code, $name, $credits, $price]) {
        CreditPlan::create(['code' => $code, 'name' => $name, 'parcel_credits' => $credits, 'price' => $price, 'currency' => 'PHP', 'is_active' => true]);
    }
    $realStore = Store::factory()->create();
    $realShopper = ShopperProfile::factory()->create();
    Booking::factory()->create(['store_id' => $realStore->id, 'shopper_profile_id' => $realShopper->id]);
    $before = demoTableCounts();

    $this->artisan('demo:seed', ['--password' => 'demo-pass-2026', '--scale' => 0.15, '--days' => 40])->assertSuccessful();

    $demo = fn () => Booking::query()->whereHas('shopper.user', fn ($q) => $q->where('email', 'like', '%@demo.abotsari.test'));
    $statuses = $demo()->pluck('status')->map(fn (BookingStatus $status): string => $status->value)->unique();
    expect($statuses)->toContain('completed')
        ->and(Rating::query()->whereIn('booking_id', $demo()->select('id'))->count())->toBeGreaterThan(0)
        ->and($demo()->where('store_id', $realStore->id)->count())->toBe(0)
        ->and(Booking::query()->where('shopper_profile_id', $realShopper->id)->count())->toBe(1)
        ->and(StoreCreditLedgerEntry::query()->selectRaw('store_id, sum(delta) as balance')->groupBy('store_id')->get()->min('balance'))->toBeGreaterThanOrEqual(0)
        ->and(User::query()->where('email', 'like', '%@demo.abotsari.test')->value('created_at')->lt(now()->subDays(30)))->toBeTrue();

    $this->artisan('demo:seed', ['--password' => 'demo-pass-2026'])->assertFailed();
    $this->artisan('demo:remove')->assertSuccessful();
    expect(demoTableCounts())->not->toBe($before);

    $this->artisan('demo:remove', ['--force' => true])->assertSuccessful();
    expect(demoTableCounts())->toBe($before)
        ->and($realStore->fresh())->not->toBeNull();
});
