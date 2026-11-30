<?php

namespace App\Http\Controllers\Admin\Concerns;

use Illuminate\Database\Eloquent\Builder;
use stdClass;

/** Grouped counts for the admin analytics endpoints, keyed so an empty map still encodes as {}. */
trait CountsRows
{
    /** @return array<string, int> */
    protected static function countBy(Builder $query, string $column): array
    {
        return (clone $query)->select($column)->selectRaw('COUNT(*) as aggregate')->whereNotNull($column)
            ->groupBy($column)->pluck('aggregate', $column)->map(fn ($count): int => (int) $count)->all();
    }

    /** @return array<string, int>|stdClass Manila date => rows, in date order */
    protected static function countByDay(Builder $query, string $column): array|stdClass
    {
        // ponytail: buckets timestamps in PHP so SQLite, MySQL and TiDB agree on Manila days; a
        // driver-specific SQL day expression if a range ever holds hundreds of thousands of rows.
        $days = (clone $query)->toBase()->pluck($column)
            ->countBy(fn ($at): string => now()->parse($at, 'UTC')->timezone('Asia/Manila')->toDateString())
            ->sortKeys()->all();

        return self::map(array_map('intval', $days));
    }

    /** A keyed map, so an empty one still encodes as {} as the contract says, never []. */
    protected static function map(array $map): array|stdClass
    {
        return $map === [] ? new stdClass : $map;
    }
}
