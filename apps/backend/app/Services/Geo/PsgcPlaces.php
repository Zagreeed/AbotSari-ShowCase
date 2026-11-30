<?php

namespace App\Services\Geo;

/**
 * Names and the parent tree of every PSGC place the console's map can show (regions, provinces and NCR
 * districts, cities and towns, barangays), from resources/geo/places.json.gz.
 */
final class PsgcPlaces
{
    public const LEVELS = ['region' => 'r', 'province' => 'p', 'city' => 'c', 'barangay' => 'b'];

    /** @var array<string, array{0: string, 1: string, 2: ?string}>|null code => [name, level letter, parent code] */
    private static ?array $places = null;

    /** @var array<string, list<string>>|null parent code ('' for the country) => child codes in PSGC order */
    private static ?array $children = null;

    public function name(string $code): ?string
    {
        return self::places()[$code][0] ?? null;
    }

    /** Whether `code` is a place at `level` (region, province, city or barangay). */
    public function exists(string $level, string $code): bool
    {
        return (self::places()[$code][1] ?? null) === (self::LEVELS[$level] ?? false);
    }

    /** @return list<array{level: string, code: string, name: string}> from the region down to the place itself */
    public function path(string $code): array
    {
        $path = [];
        $levels = array_flip(self::LEVELS);
        while ($code !== null && isset(self::places()[$code])) {
            [$name, $level, $parent] = self::places()[$code];
            array_unshift($path, ['level' => $levels[$level], 'code' => $code, 'name' => $name]);
            $code = $parent;
        }

        return $path;
    }

    /** @return array<string, string> child code => name, in PSGC order; the regions when `code` is null */
    public function children(?string $code): array
    {
        if (self::$children === null) {
            self::$children = [];
            foreach (self::places() as $child => [, , $parent]) {
                self::$children[$parent ?? ''][] = (string) $child;
            }
            foreach (self::$children as &$codes) {
                sort($codes);
            }
        }

        $names = [];
        foreach (self::$children[$code ?? ''] ?? [] as $child) {
            $names[$child] = self::places()[$child][0];
        }

        return $names;
    }

    /**
     * Places whose name contains `query`, regions first and barangays last.
     *
     * @return list<array{level: string, code: string, name: string}>
     */
    public function search(string $query, int $limit = 20): array
    {
        $needle = mb_strtolower(trim($query));
        if ($needle === '') {
            return [];
        }
        $levels = array_flip(self::LEVELS);
        $hits = [];
        foreach (self::places() as $code => [$name, $level]) {
            $at = mb_stripos($name, $needle);
            if ($at !== false) {
                // Rank: higher levels first, then names that start with the query, then shorter names.
                $hits[] = [array_search($level, array_values(self::LEVELS), true), $at === 0 ? 0 : 1, mb_strlen($name), (string) $code, $name, $levels[$level]];
            }
        }
        sort($hits);

        return array_map(fn (array $hit): array => ['level' => $hit[5], 'code' => $hit[3], 'name' => $hit[4]], array_slice($hits, 0, $limit));
    }

    private static function places(): array
    {
        return self::$places ??= json_decode((string) gzdecode((string) file_get_contents(resource_path('geo/places.json.gz'))), true, flags: JSON_THROW_ON_ERROR);
    }
}
