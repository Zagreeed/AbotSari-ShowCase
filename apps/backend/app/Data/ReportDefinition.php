<?php

namespace App\Data;

use App\Enums\ReportAudience;
use App\Enums\ReportFrequency;
use App\Exceptions\BusinessRuleException;
use App\Services\Admin\Reports\ReportCatalogue;
use Carbon\CarbonImmutable;

/**
 * What a report holds: its period, place, reader and ordered sections. Stored as JSON on drafts,
 * built reports and schedules; every read goes through `fromArray`, which fills defaults and applies
 * the reader's locks (Investor reports never show store names).
 *
 * A section's `scope` is a pinned Analytics view: its own range and filters, used instead of the report's.
 */
final readonly class ReportDefinition
{
    public const PRESETS = ['this_month', 'last_month', 'last_quarter', 'last_week', 'custom'];

    /**
     * @param  array{level: string, code: string}|null  $area
     * @param  list<array{key: string, on: bool, format: string|null, note: array{headline: string|null, why: string|null, recommendation: string|null}|null, finding_notes: list<array{finding: string, headline: string|null, why: string|null, recommendation: string|null}>, scope: array<string, mixed>|null, label: string|null}>  $sections
     */
    public function __construct(
        public string $preset,
        public ?string $from,
        public ?string $to,
        public bool $compare,
        public ?array $area,
        public ReportAudience $audience,
        public bool $showStoreNames,
        public bool $confidential,
        public array $sections,
    ) {}

    public static function fromArray(array $input): self
    {
        $audience = ReportAudience::tryFrom((string) ($input['audience'] ?? '')) ?? ReportAudience::Internal;
        $period = (array) ($input['period'] ?? []);
        $area = $input['area'] ?? null;
        $sections = [];
        foreach ((array) ($input['sections'] ?? []) as $section) {
            $key = (string) ($section['key'] ?? '');
            if (! isset(ReportCatalogue::SECTIONS[$key])) {
                continue;
            }
            $formats = ReportCatalogue::SECTIONS[$key]['formats'];
            $format = $section['format'] ?? null;
            $sections[] = [
                'key' => $key,
                'on' => (bool) ($section['on'] ?? true),
                'format' => $formats === [] ? null : (in_array($format, $formats, true) ? $format : 'both'),
                'note' => self::note($section['note'] ?? null),
                'finding_notes' => array_values(array_filter(array_map(
                    fn (mixed $n): ?array => is_array($n) && is_string($n['finding'] ?? null) && ($note = self::note($n)) !== null ? ['finding' => $n['finding'], ...$note] : null,
                    (array) ($section['finding_notes'] ?? []),
                ))),
                'scope' => is_array($section['scope'] ?? null) ? $section['scope'] : null,
                'label' => isset($section['label']) ? (string) $section['label'] : null,
            ];
        }

        return new self(
            preset: in_array($period['preset'] ?? null, self::PRESETS, true) ? $period['preset'] : 'this_month',
            from: $period['from'] ?? null,
            to: $period['to'] ?? null,
            compare: (bool) ($input['compare'] ?? true),
            area: is_array($area) && isset($area['level'], $area['code']) ? ['level' => (string) $area['level'], 'code' => (string) $area['code']] : null,
            audience: $audience,
            showStoreNames: $audience === ReportAudience::Investor ? false : (bool) ($input['show_store_names'] ?? true),
            confidential: (bool) ($input['confidential'] ?? false),
            sections: $sections,
        );
    }

    /** A new draft's settings: the template's sections in order, its reader, this month so far. */
    public static function forTemplate(string $template): self
    {
        $spec = ReportCatalogue::TEMPLATES[$template];

        return self::fromArray([
            'audience' => $spec['audience'],
            'sections' => array_map(fn (string $key): array => ['key' => $key, 'on' => true], $spec['sections']),
        ]);
    }

    /**
     * @return array{
     *     period: array{preset: string, from: string|null, to: string|null},
     *     compare: bool,
     *     area: array{level: string, code: string}|null,
     *     audience: string,
     *     show_store_names: bool,
     *     confidential: bool,
     *     sections: list<array{key: string, on: bool, format: string|null, note: array{headline: string|null, why: string|null, recommendation: string|null}|null, finding_notes: list<array{finding: string, headline: string|null, why: string|null, recommendation: string|null}>, scope: array{level?: string, area?: string, store_status?: string, shopper_status?: string, types?: string}|null, label: string|null}>
     * }
     */
    public function toArray(): array
    {
        return [
            'period' => ['preset' => $this->preset, 'from' => $this->from, 'to' => $this->to],
            'compare' => $this->compare,
            'area' => $this->area,
            'audience' => $this->audience->value,
            'show_store_names' => $this->showStoreNames,
            'confidential' => $this->confidential,
            'sections' => $this->sections,
        ];
    }

    /** @return list<array<string, mixed>> the sections that print, in order */
    public function included(): array
    {
        return array_values(array_filter($this->sections, fn (array $section): bool => $section['on']));
    }

    /** Refuses a section the reader may not get, so a Partner or Investor PDF can never carry it. */
    public function assertAllowed(): void
    {
        foreach ($this->included() as $section) {
            if (! ReportCatalogue::allows($section['key'], $this->audience)) {
                throw new BusinessRuleException('REPORT_SECTION_NOT_ALLOWED', ReportCatalogue::SECTIONS[$section['key']]['title'].' can\'t go in a report written for '.strtolower($this->audience->label()).'.', 422);
            }
        }
    }

    /**
     * The period as Manila dates, inclusive. Relative presets read from `now`, so a schedule run on
     * the 1st covers the month just ended.
     *
     * @return array{0: string, 1: string}
     */
    public function period(?CarbonImmutable $now = null): array
    {
        $today = ($now ?? CarbonImmutable::now())->timezone('Asia/Manila')->startOfDay();

        return match ($this->preset) {
            'last_month' => [$today->subMonthNoOverflow()->startOfMonth()->toDateString(), $today->subMonthNoOverflow()->endOfMonth()->toDateString()],
            'last_quarter' => [$today->subQuarterNoOverflow()->startOfQuarter()->toDateString(), $today->subQuarterNoOverflow()->endOfQuarter()->toDateString()],
            'last_week' => [$today->subWeek()->startOfWeek(CarbonImmutable::MONDAY)->toDateString(), $today->subWeek()->endOfWeek(CarbonImmutable::SUNDAY)->toDateString()],
            'custom' => [(string) $this->from, (string) $this->to],
            default => [$today->startOfMonth()->toDateString(), $today->toDateString()],
        };
    }

    public static function presetFor(ReportFrequency $frequency): string
    {
        return match ($frequency) {
            ReportFrequency::Weekly => 'last_week',
            ReportFrequency::Monthly => 'last_month',
            ReportFrequency::Quarterly => 'last_quarter',
        };
    }

    public function with(array $changes): self
    {
        return self::fromArray([...$this->toArray(), ...$changes]);
    }

    /** @return array{headline: string|null, why: string|null, recommendation: string|null}|null */
    private static function note(mixed $note): ?array
    {
        if (! is_array($note)) {
            return null;
        }
        $clean = array_map(fn (mixed $text): ?string => is_string($text) && trim($text) !== '' ? trim($text) : null, [
            'headline' => $note['headline'] ?? null, 'why' => $note['why'] ?? null, 'recommendation' => $note['recommendation'] ?? null,
        ]);

        return array_filter($clean) === [] ? null : $clean;
    }
}
