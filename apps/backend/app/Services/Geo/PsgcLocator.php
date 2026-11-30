<?php

namespace App\Services\Geo;

/**
 * Places a coordinate in its PSGC region, province (NCR: district), city or town, and barangay, from the
 * low-res boundaries scripts/geo/build-geo.mjs writes to resources/geo (the same source the admin
 * console's map draws, so the codes always match). Each level reads only its parent's file.
 */
final class PsgcLocator
{
    /** A point this close to an area's edge (in degrees, about 5.5 km) still counts: low-res coasts cut off shore-side stores. */
    private const COAST_TOLERANCE = 0.05;

    /** Files kept decoded between calls. */
    private const CACHE_FILES = 64;

    /** @var array<string, list<array{code: string, rings: list<list<array{0: float, 1: float}>>, bbox: array{0: float, 1: float, 2: float, 3: float}}>> */
    private static array $files = [];

    /** @return array{region_code: ?string, province_code: ?string, city_code: ?string, barangay_code: ?string} */
    public function place(float $latitude, float $longitude): array
    {
        $codes = ['region_code' => null, 'province_code' => null, 'city_code' => null, 'barangay_code' => null];
        $parent = null;
        foreach (['region_code' => 'regions.json', 'province_code' => 'regions', 'city_code' => 'provdists', 'barangay_code' => 'municities'] as $column => $file) {
            $areas = $parent === null ? self::areas($file) : self::areas("{$file}/{$parent}.json.gz");
            $parent = $this->locateIn($areas, $latitude, $longitude);
            if ($parent === null) {
                break;
            }
            $codes[$column] = $parent;
        }

        return $codes;
    }

    /** @param list<array{code: string, rings: list<list<array{0: float, 1: float}>>, bbox: array{0: float, 1: float, 2: float, 3: float}}> $areas */
    private function locateIn(array $areas, float $latitude, float $longitude): ?string
    {
        foreach ($areas as $area) {
            [$minX, $minY, $maxX, $maxY] = $area['bbox'];
            if ($longitude >= $minX && $longitude <= $maxX && $latitude >= $minY && $latitude <= $maxY && $this->inside($longitude, $latitude, $area['rings'])) {
                return $area['code'];
            }
        }

        // ponytail: scans every edge of every nearby area; index edges if stores ever resolve in bulk often.
        $nearest = null;
        $best = self::COAST_TOLERANCE;
        foreach ($areas as $area) {
            [$minX, $minY, $maxX, $maxY] = $area['bbox'];
            if ($longitude < $minX - $best || $longitude > $maxX + $best || $latitude < $minY - $best || $latitude > $maxY + $best) {
                continue;
            }
            foreach ($area['rings'] as $ring) {
                for ($i = 0, $j = count($ring) - 1; $i < count($ring); $j = $i++) {
                    $distance = $this->segmentDistance($longitude, $latitude, $ring[$j], $ring[$i]);
                    if ($distance < $best) {
                        $best = $distance;
                        $nearest = $area['code'];
                    }
                }
            }
        }

        return $nearest;
    }

    /** @param list<list<array{0: float, 1: float}>> $rings */
    private function inside(float $x, float $y, array $rings): bool
    {
        // Even-odd ray casting over every ring, so holes and multi-part areas both work.
        $inside = false;
        foreach ($rings as $ring) {
            for ($i = 0, $j = count($ring) - 1; $i < count($ring); $j = $i++) {
                [$xi, $yi] = $ring[$i];
                [$xj, $yj] = $ring[$j];
                if ((($yi > $y) !== ($yj > $y)) && ($x < ($xj - $xi) * ($y - $yi) / ($yj - $yi) + $xi)) {
                    $inside = ! $inside;
                }
            }
        }

        return $inside;
    }

    /** @param array{0: float, 1: float} $a @param array{0: float, 1: float} $b */
    private function segmentDistance(float $x, float $y, array $a, array $b): float
    {
        [$ax, $ay] = $a;
        [$bx, $by] = $b;
        $dx = $bx - $ax;
        $dy = $by - $ay;
        $lengthSquared = $dx * $dx + $dy * $dy;
        $t = $lengthSquared > 0 ? max(0, min(1, (($x - $ax) * $dx + ($y - $ay) * $dy) / $lengthSquared)) : 0;

        return hypot($x - ($ax + $t * $dx), $y - ($ay + $t * $dy));
    }

    /** @return list<array{code: string, rings: list<list<array{0: float, 1: float}>>, bbox: array{0: float, 1: float, 2: float, 3: float}}> one level's areas, from a file under resources/geo */
    public static function areas(string $file): array
    {
        if (isset(self::$files[$file])) {
            return self::$files[$file];
        }
        $path = resource_path("geo/{$file}");
        if (! is_file($path)) {
            return [];
        }
        $raw = (string) file_get_contents($path);
        $areas = json_decode(str_ends_with($file, '.gz') ? (string) gzdecode($raw) : $raw, true, flags: JSON_THROW_ON_ERROR);
        // Simplification can leave a tiny area with no points: it can't hold a pin, so it is dropped.
        $areas = array_values(array_filter($areas, fn (array $area): bool => array_merge([], ...$area['rings']) !== []));
        foreach ($areas as &$area) {
            $points = array_merge(...$area['rings']);
            $xs = array_column($points, 0);
            $ys = array_column($points, 1);
            $area['bbox'] = [min($xs), min($ys), max($xs), max($ys)];
        }
        // ponytail: drops the whole cache when full; an LRU if bulk locating ever thrashes it.
        if (count(self::$files) >= self::CACHE_FILES) {
            self::$files = [];
        }

        return self::$files[$file] = $areas;
    }
}
