<?php

namespace App\Console\Commands;

use App\Services\Geo\PsgcLocator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Fills each store's PSGC region, province, city and barangay codes from its pin. */
class LocateStoresCommand extends Command
{
    protected $signature = 'stores:locate {--all : Re-place every store, not only those without a barangay}';

    protected $description = 'Place stores in their PSGC region, province, city and barangay from their pins';

    public function handle(PsgcLocator $locator): int
    {
        $placed = 0;
        $unplaced = 0;
        // The query builder, not the model: no saving hook, no events, no touched timestamps.
        DB::table('stores')->whereNotNull('latitude')->whereNotNull('longitude')
            ->when(! $this->option('all'), fn ($stores) => $stores->whereNull('barangay_code'))
            ->select(['id', 'latitude', 'longitude'])
            ->chunkById(200, function ($stores) use ($locator, &$placed, &$unplaced): void {
                foreach ($stores as $store) {
                    $codes = $locator->place((float) $store->latitude, (float) $store->longitude);
                    DB::table('stores')->where('id', $store->id)->update($codes);
                    $codes['barangay_code'] === null ? $unplaced++ : $placed++;
                }
            });

        $this->info("Placed {$placed} stores down to their barangay; {$unplaced} could not be placed that far.");

        return self::SUCCESS;
    }
}
