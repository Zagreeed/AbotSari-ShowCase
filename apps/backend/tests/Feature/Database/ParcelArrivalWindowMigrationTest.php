<?php

use App\Models\Parcel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

it('turns a scheduled instant into a one-day window on its Philippine date and back', function () {
    $parcel = Parcel::factory()->create();
    $migration = require glob(database_path('migrations/*_add_content_category_and_expected_dates_to_parcels.php'))[0];

    $migration->down();
    // 17:30 UTC on June 9 is already June 10 in Manila.
    DB::table('parcels')->where('id', $parcel->id)->update(['scheduled_for' => '2026-06-09 17:30:00']);
    expect(Schema::hasColumn('parcels', 'expected_from'))->toBeFalse();

    $migration->up();
    $row = DB::table('parcels')->where('id', $parcel->id)->first();
    expect(Schema::hasColumn('parcels', 'scheduled_for'))->toBeFalse()
        ->and(substr((string) $row->expected_from, 0, 10))->toBe('2026-06-10')
        ->and(substr((string) $row->expected_until, 0, 10))->toBe('2026-06-10')
        ->and($row->content_category)->toBeNull();
});
