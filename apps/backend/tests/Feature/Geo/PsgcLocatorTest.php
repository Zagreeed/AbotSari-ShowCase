<?php

use App\Models\Store;
use App\Services\Geo\PsgcLocator;
use App\Services\Geo\PsgcPlaces;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

// A Cebu City pin (Central Visayas) and a Quezon City pin (NCR).
const PSGC_CEBU = ['latitude' => 10.3157, 'longitude' => 123.8854];
const PSGC_QC = ['latitude' => 14.6760, 'longitude' => 121.0437];

it('places a pin in its region, province, city and barangay', function () {
    $places = app(PsgcPlaces::class);
    $cebu = app(PsgcLocator::class)->place(PSGC_CEBU['latitude'], PSGC_CEBU['longitude']);

    expect($cebu['region_code'])->toBe('700000000')
        ->and($cebu['province_code'])->toBe('702200000')
        ->and($cebu['city_code'])->toBe('730600000')
        ->and($cebu['barangay_code'])->not->toBeNull()
        ->and(array_column($places->path($cebu['barangay_code']), 'code'))->toBe(['700000000', '702200000', '730600000', $cebu['barangay_code']])
        ->and($places->name('730600000'))->toBe('Cebu City');

    $qc = app(PsgcLocator::class)->place(PSGC_QC['latitude'], PSGC_QC['longitude']);
    expect($qc['region_code'])->toBe('1300000000')
        ->and($places->name($qc['province_code']))->toBe('Second District')
        ->and($places->name($qc['city_code']))->toBe('Quezon City')
        ->and($qc['barangay_code'])->not->toBeNull();
});

it('leaves a pin at sea unplaced and snaps a pin just off the coast', function () {
    expect(app(PsgcLocator::class)->place(15.0, 117.0))
        ->toBe(['region_code' => null, 'province_code' => null, 'city_code' => null, 'barangay_code' => null]);

    // Just off Cebu City's shore, in the channel: still Cebu City.
    $shore = app(PsgcLocator::class)->place(10.2905, 123.9100);
    expect($shore['city_code'])->not->toBeNull()->and($shore['province_code'])->toBe('702200000');
});

it('knows each place by level, its children and a name search', function () {
    $places = app(PsgcPlaces::class);

    expect($places->exists('city', '730600000'))->toBeTrue()
        ->and($places->exists('province', '730600000'))->toBeFalse()
        ->and($places->children(null))->toHaveCount(18)
        ->and($places->children('730600000'))->toHaveCount(80)
        ->and($places->search('Inayawan')[0])->toBe(['level' => 'barangay', 'code' => '730600032', 'name' => 'Inayawan'])
        ->and($places->search('Cebu')[0]['level'])->toBe('province');
});

it('re-places a store whenever its pin moves', function () {
    $store = Store::factory()->create(PSGC_QC);
    expect($store->region_code)->toBe('1300000000')->and($store->barangay_code)->not->toBeNull();

    $store->update(PSGC_CEBU);
    expect($store->fresh())->region_code->toBe('700000000')->city_code->toBe('730600000');
});

it('fills missing codes from stores:locate, and every store with --all', function () {
    $store = Store::factory()->create(PSGC_CEBU);
    DB::table('stores')->where('id', $store->id)->update(['province_code' => null, 'city_code' => null, 'barangay_code' => null]);

    $this->artisan('stores:locate')->expectsOutputToContain('Placed 1 stores')->assertSuccessful();
    expect($store->fresh()->city_code)->toBe('730600000');

    DB::table('stores')->where('id', $store->id)->update(['city_code' => '999']);
    $this->artisan('stores:locate')->expectsOutputToContain('Placed 0 stores')->assertSuccessful();
    $this->artisan('stores:locate', ['--all' => true])->assertSuccessful();
    expect($store->fresh()->city_code)->toBe('730600000');
});
