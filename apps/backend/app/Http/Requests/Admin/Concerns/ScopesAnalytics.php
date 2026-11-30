<?php

namespace App\Http\Requests\Admin\Concerns;

use App\Enums\BookingType;
use App\Services\Admin\AnalyticsScope;
use App\Services\Geo\PsgcPlaces;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * The Analytics filter bar as request parameters: a place at any PSGC level, store statuses, active
 * shoppers only, and booking types. Every analytics endpoint and record table reads them the same way.
 */
trait ScopesAnalytics
{
    /** @return array<string, mixed> */
    protected function scopeRules(): array
    {
        return [
            /** The level of `area`: region, province (NCR: district), city (or town) or barangay. Sent with `area`. */
            'level' => ['nullable', 'required_with:area', Rule::in(array_keys(PsgcPlaces::LEVELS))],
            /** A PSGC code at `level`; leave both out for the whole network. */
            'area' => ['nullable', 'required_with:level', 'string', 'regex:/^\d{9,10}$/'],
            /** Comma list of listed, not_listed, low_credit, near_full; a store matching any of them counts. */
            'store_status' => ['sometimes', 'string', 'max:60', self::commaListOf(AnalyticsScope::STORE_STATUSES)],
            /** `active` counts only bookings by shoppers whose accounts are active. */
            'shopper_status' => ['sometimes', Rule::in(['all', 'active'])],
            /** Comma list of booking types: walk_in, pre_scheduled, on_demand. */
            'types' => ['sometimes', 'string', 'max:60', self::commaListOf(array_column(BookingType::cases(), 'value'))],
        ];
    }

    protected function checkScope(Validator $validator): void
    {
        if ($validator->errors()->hasAny(['level', 'area']) || ! $this->filled('area')) {
            return;
        }
        if (! app(PsgcPlaces::class)->exists((string) $this->input('level'), (string) $this->input('area'))) {
            $validator->errors()->add('area', 'Pick a place from the list.');
        }
    }

    /** @param  array{0: CarbonImmutable, 1: CarbonImmutable}|null  $range */
    public function analyticsScope(?array $range): AnalyticsScope
    {
        return new AnalyticsScope(
            from: $range[0] ?? null,
            to: $range[1] ?? null,
            level: $this->filled('area') ? (string) $this->validated('level') : null,
            area: $this->filled('area') ? (string) $this->validated('area') : null,
            storeStatuses: self::listOf($this->validated('store_status')),
            types: self::listOf($this->validated('types')),
            activeShoppers: $this->validated('shopper_status') === 'active',
        );
    }

    /** @return list<string> */
    protected static function listOf(mixed $value): array
    {
        return is_string($value) && $value !== '' ? array_values(array_unique(explode(',', $value))) : [];
    }

    /** @param  list<string>  $allowed */
    protected static function commaListOf(array $allowed): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($allowed): void {
            foreach (explode(',', (string) $value) as $item) {
                if (! in_array($item, $allowed, true)) {
                    $fail("The {$attribute} may only list ".implode(', ', $allowed).'.');

                    return;
                }
            }
        };
    }
}
