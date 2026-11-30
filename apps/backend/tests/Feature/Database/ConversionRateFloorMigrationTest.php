<?php

use App\Models\PricingPolicy;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function conversionFloorMigration(): object
{
    return require database_path('migrations/2026_10_26_000001_raise_conversion_rate_floor_to_two_percent.php');
}

it('appends a 2% floor version and lifts only stores charging less with the fee on', function () {
    PricingPolicy::factory()->create(['conversion_rate_min' => '0.00', 'conversion_rate_default' => '1.00']);
    $versionBefore = PricingPolicy::current()->version;
    $low = Store::factory()->create();
    $low->settings()->update(['digital_cod_prefunding_enabled' => true, 'cod_conversion_enabled' => true, 'cod_conversion_rate' => '1.00', 'max_digital_cod_amount' => '500.00']);
    $off = Store::factory()->create();
    $lockBefore = $low->settings()->value('lock_version');

    conversionFloorMigration()->up();

    $policy = PricingPolicy::current();
    expect($policy->version)->toBe($versionBefore + 1)
        ->and($policy->only(['conversion_rate_min', 'conversion_rate_default', 'stores_adjusted']))
        ->toBe(['conversion_rate_min' => '2.00', 'conversion_rate_default' => '2.00', 'stores_adjusted' => 1])
        ->and($low->settings()->value('cod_conversion_rate'))->toEqual('2.00')
        ->and($low->settings()->value('lock_version'))->toBe($lockBefore + 1)
        ->and($off->settings()->value('cod_conversion_rate'))->toEqual('0.00');

    // Already at the floor: nothing more to append.
    conversionFloorMigration()->up();
    expect(PricingPolicy::current()->version)->toBe($versionBefore + 1);
});
