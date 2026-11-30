<?php

namespace App\Http\Requests\Admin\Concerns;

use App\Data\ReportDefinition;
use App\Enums\BookingType;
use App\Enums\ReportAudience;
use App\Services\Admin\AnalyticsScope;
use App\Services\Admin\Reports\ReportCatalogue;
use App\Services\Geo\PsgcPlaces;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** The rules for a report's settings (`definition`) and for a pinned Analytics view (`scope`). */
trait ValidatesReportDefinition
{
    /** @return array<string, mixed> the settings, sent whole when sent at all */
    protected function definitionRules(string $prefix = 'definition'): array
    {
        return [
            $prefix => ['sometimes', 'array'],
            "{$prefix}.period" => ['required_with:'.$prefix, 'array'],
            /** this_month (to date), last_month, last_quarter, last_week or custom. */
            "{$prefix}.period.preset" => ['required_with:'.$prefix, Rule::in(ReportDefinition::PRESETS)],
            "{$prefix}.period.from" => ['nullable', 'required_if:'.$prefix.'.period.preset,custom', 'date_format:Y-m-d', 'before_or_equal:today'],
            "{$prefix}.period.to" => ['nullable', 'required_if:'.$prefix.'.period.preset,custom', 'date_format:Y-m-d', 'after_or_equal:'.$prefix.'.period.from', 'before_or_equal:today'],
            "{$prefix}.compare" => ['required_with:'.$prefix, 'boolean'],
            "{$prefix}.area" => ['nullable', 'array'],
            "{$prefix}.area.level" => ['required_with:'.$prefix.'.area', Rule::in(array_keys(PsgcPlaces::LEVELS))],
            "{$prefix}.area.code" => ['required_with:'.$prefix.'.area', 'string', 'regex:/^\d{9,10}$/'],
            "{$prefix}.audience" => ['required_with:'.$prefix, Rule::enum(ReportAudience::class)],
            "{$prefix}.show_store_names" => ['required_with:'.$prefix, 'boolean'],
            "{$prefix}.confidential" => ['required_with:'.$prefix, 'boolean'],
            "{$prefix}.sections" => ['required_with:'.$prefix, 'array', 'max:60'],
            "{$prefix}.sections.*.key" => ['required_with:'.$prefix, Rule::in(array_keys(ReportCatalogue::SECTIONS))],
            "{$prefix}.sections.*.on" => ['required_with:'.$prefix, 'boolean'],
            "{$prefix}.sections.*.format" => ['nullable', Rule::in(ReportCatalogue::FORMATS)],
            "{$prefix}.sections.*.label" => ['nullable', 'string', 'max:120'],
            ...$this->noteRules("{$prefix}.sections.*.note"),
            "{$prefix}.sections.*.finding_notes" => ['nullable', 'array', 'max:10'],
            ...$this->noteRules("{$prefix}.sections.*.finding_notes.*"),
            /** Which finding the note is about: near_full, unanswered_on_demand, shoppers_outgrowing_stores, fastest_growing_type or low_credit. */
            "{$prefix}.sections.*.finding_notes.*.finding" => ['required_with:'.$prefix, Rule::in(['near_full', 'unanswered_on_demand', 'shoppers_outgrowing_stores', 'fastest_growing_type', 'low_credit'])],
            ...$this->scopeRules("{$prefix}.sections.*.scope"),
        ];
    }

    /** @return array<string, mixed> */
    protected function noteRules(string $key): array
    {
        return [
            $key => ['nullable', 'array'],
            "{$key}.headline" => ['nullable', 'string', 'max:160'],
            "{$key}.why" => ['nullable', 'string', 'max:600'],
            "{$key}.recommendation" => ['nullable', 'string', 'max:600'],
        ];
    }

    /** @return array<string, mixed> a pinned view's filters, as the Analytics filter bar sends them */
    protected function scopeRules(string $key): array
    {
        $comma = fn (array $allowed) => function (string $attribute, mixed $value, \Closure $fail) use ($allowed): void {
            if (array_diff(explode(',', (string) $value), $allowed) !== []) {
                $fail("The {$attribute} may only list ".implode(', ', $allowed).'.');
            }
        };

        return [
            $key => ['nullable', 'array'],
            "{$key}.level" => ['nullable', 'required_with:'.$key.'.area', Rule::in(array_keys(PsgcPlaces::LEVELS))],
            "{$key}.area" => ['nullable', 'required_with:'.$key.'.level', 'string', 'regex:/^\d{9,10}$/'],
            "{$key}.store_status" => ['nullable', 'string', 'max:60', $comma(AnalyticsScope::STORE_STATUSES)],
            "{$key}.shopper_status" => ['nullable', Rule::in(['all', 'active'])],
            "{$key}.types" => ['nullable', 'string', 'max:60', $comma(array_column(BookingType::cases(), 'value'))],
        ];
    }

    /** A section the reader may not get is refused here, before it is ever saved. */
    protected function checkDefinition(Validator $validator, string $prefix = 'definition'): void
    {
        if ($validator->errors()->isNotEmpty()) {
            return;
        }
        $audience = ReportAudience::from((string) $this->input("{$prefix}.audience"));
        foreach ((array) $this->input("{$prefix}.sections") as $i => $section) {
            if (($section['on'] ?? false) && ! ReportCatalogue::allows((string) $section['key'], $audience)) {
                $validator->errors()->add("{$prefix}.sections.{$i}.key", ReportCatalogue::SECTIONS[$section['key']]['title'].' can\'t go in a report written for '.strtolower($audience->label()).'.');
            }
        }
        $area = $this->input("{$prefix}.area");
        if (is_array($area) && ! app(PsgcPlaces::class)->exists((string) $area['level'], (string) $area['code'])) {
            $validator->errors()->add("{$prefix}.area.code", 'Pick a place from the list.');
        }
        if ($this->input("{$prefix}.period.preset") === 'custom') {
            $this->checkSpan($validator, "{$prefix}.period.from", "{$prefix}.period.to");
        }
    }

    /** A custom period is at most 366 days, as on Analytics. */
    protected function checkSpan(Validator $validator, string $from, string $to): void
    {
        if ($validator->errors()->isEmpty() && $this->filled($from) && $this->filled($to)
            && now()->parse($this->input($from))->diffInDays(now()->parse($this->input($to))) > 365) {
            $validator->errors()->add($to, 'A report may cover at most 366 days.');
        }
    }

    /** A pinned view's place must be a real PSGC place at its level. */
    protected function checkScopePlace(Validator $validator, string $key): void
    {
        $scope = $this->input($key);
        if ($validator->errors()->isEmpty() && is_array($scope) && filled($scope['area'] ?? null)
            && ! app(PsgcPlaces::class)->exists((string) ($scope['level'] ?? ''), (string) $scope['area'])) {
            $validator->errors()->add("{$key}.area", 'Pick a place from the list.');
        }
    }
}
