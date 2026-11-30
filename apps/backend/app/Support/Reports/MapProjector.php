<?php

namespace App\Support\Reports;

use App\Services\Geo\PsgcLocator;
use App\Services\Geo\PsgcPlaces;

/**
 * Draws a scope's map for a report page from the same low-res PSGC rings the backend locator reads:
 * the scope's children as SVG paths (at barangay level, the barangay itself) and a projection for
 * store pins. Equirectangular with x scaled by the cosine of the middle latitude, as the console's map.
 */
final class MapProjector
{
    /** Each scope level's file of child areas under resources/geo. */
    private const FILES = ['network' => 'regions.json', 'region' => 'regions/%s.json.gz', 'province' => 'provdists/%s.json.gz', 'city' => 'municities/%s.json.gz'];

    public function __construct(private readonly PsgcPlaces $places) {}

    /**
     * @return array{width: float, height: float, areas: list<array{code: string, d: string}>, project: \Closure(float, float): array{0: float, 1: float}}|null
     */
    public function draw(?string $level, ?string $code, float $width, float $height): ?array
    {
        $level ??= 'network';
        if ($level === 'barangay') {
            $path = $this->places->path((string) $code);
            $city = $path[count($path) - 2]['code'] ?? null;
            $areas = $city === null ? [] : array_values(array_filter(PsgcLocator::areas(sprintf(self::FILES['city'], $city)), fn (array $area): bool => $area['code'] === $code));
        } else {
            $areas = PsgcLocator::areas(sprintf(self::FILES[$level], (string) $code));
        }
        if ($areas === []) {
            return null;
        }

        [$minX, $minY, $maxX, $maxY] = [INF, INF, -INF, -INF];
        foreach ($areas as $area) {
            [$minX, $minY, $maxX, $maxY] = [min($minX, $area['bbox'][0]), min($minY, $area['bbox'][1]), max($maxX, $area['bbox'][2]), max($maxY, $area['bbox'][3])];
        }
        $k = cos(deg2rad(($minY + $maxY) / 2));
        $spanX = max(1e-6, ($maxX - $minX) * $k);
        $spanY = max(1e-6, $maxY - $minY);
        $scale = min($width / $spanX, $height / $spanY) * 0.94;
        $offsetX = ($width - $spanX * $scale) / 2;
        $offsetY = ($height - $spanY * $scale) / 2;
        $project = fn (float $lon, float $lat): array => [round($offsetX + ($lon - $minX) * $k * $scale, 1), round($offsetY + ($maxY - $lat) * $scale, 1)];

        return [
            'width' => $width,
            'height' => $height,
            'areas' => array_map(fn (array $area): array => [
                'code' => (string) $area['code'],
                'd' => implode('', array_map(function (array $ring) use ($project): string {
                    $points = array_map(fn (array $p): string => implode(',', $project($p[0], $p[1])), $ring);

                    return 'M'.implode('L', $points).'Z';
                }, $area['rings'])),
            ], $areas),
            'project' => $project,
        ];
    }
}
