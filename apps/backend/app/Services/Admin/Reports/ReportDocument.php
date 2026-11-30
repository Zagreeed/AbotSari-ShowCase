<?php

namespace App\Services\Admin\Reports;

use App\Data\ReportDefinition;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\ReportAudience;
use App\Enums\UserRole;
use App\Models\AdminReport;
use App\Models\AuditLog;
use App\Models\CreditPlan;
use App\Services\Admin\AnalyticsScope;
use App\Services\Admin\NetworkAnalytics;
use App\Services\Geo\PsgcPlaces;
use App\Support\Reports\Chart;
use App\Support\Reports\Fmt;
use App\Support\Reports\MapProjector;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Str;

/**
 * Turns a report's definition into its pages: each included section's figures from NetworkAnalytics
 * under the report's period and place (or a pinned view's filters), with the reader's rules applied,
 * split into fixed A4 sheets so the page count, the contents page and the footers are known before
 * printing. The same HTML is the console's preview and the PDF.
 */
final class ReportDocument
{
    /** Table rows that fit under a page's heading, by orientation. */
    public const ROWS = ['portrait' => 28, 'landscape' => 18];

    private ReportDefinition $definition;

    private AdminReport $report;

    private string $from;

    private string $to;

    /** @var array<string, mixed> figures already worked out for a scope */
    private array $memo = [];

    /** @var array<int, int> store id => its number when names are hidden */
    private array $hidden = [];

    public function __construct(private readonly NetworkAnalytics $analytics, private readonly PsgcPlaces $places, private readonly MapProjector $maps) {}

    /**
     * @param  (Closure(int, int, string): void)|null  $progress  called before each section with (done, total, title)
     * @return array{pages: list<array{n: int, section: string, title: string, orientation: string}>, html: string, summary: string, from: string, to: string}
     */
    public function build(AdminReport $report, ?Closure $progress = null): array
    {
        $this->report = $report;
        $this->definition = ReportDefinition::fromArray($report->definition);
        $this->memo = [];
        $this->hidden = [];
        [$this->from, $this->to] = $report->period_from && $report->period_to
            ? [$report->period_from->toDateString(), $report->period_to->toDateString()]
            : $this->definition->period();

        $included = array_values(array_filter($this->definition->included(), fn (array $s): bool => ReportCatalogue::allows($s['key'], $this->definition->audience)));
        $pages = [];
        foreach ($included as $i => $section) {
            $spec = ReportCatalogue::SECTIONS[$section['key']];
            $title = $section['label'] ? $spec['title'].': '.$section['label'] : $spec['title'];
            $progress?->__invoke($i, count($included), $title);
            $built = $this->section($section, $this->scope($section));
            foreach ($built as $j => $data) {
                $pages[] = [
                    'section' => $section['key'],
                    'index' => $i,
                    'title' => $title,
                    'orientation' => $spec['orientation'],
                    'format' => $section['format'] ?? 'both',
                    'note' => $j === 0 ? $section['note'] : null,
                    'continued' => $j > 0,
                    'data' => $data,
                ];
            }
        }

        foreach ($pages as $n => &$page) {
            $page['n'] = $n + 1;
        }
        unset($page);
        $starts = [];
        foreach ($pages as $page) {
            $starts[$page['index']] ??= ['title' => $page['title'], 'page' => $page['n'], 'orientation' => $page['orientation']];
        }
        foreach ($pages as &$page) {
            if ($page['section'] === 'contents') {
                $page['data']['entries'] = array_values(array_filter($starts, fn (array $s): bool => $s['title'] !== 'Cover' && $s['title'] !== 'Contents'));
            }
        }
        unset($page);

        $html = view('reports.document', [
            'pages' => $pages,
            'total' => count($pages),
            'title' => $report->title,
            'period' => Fmt::span($this->from, $this->to),
            'confidential' => $this->definition->confidential,
            'font' => base64_encode((string) file_get_contents(resource_path('reports/plus-jakarta-sans.woff2'))),
            'logo' => base64_encode((string) file_get_contents(resource_path('reports/abotsari-mark.png'))),
        ])->render();

        return [
            'pages' => array_map(fn (array $p): array => ['n' => $p['n'], 'section' => $p['section'], 'title' => $p['title'], 'orientation' => $p['orientation']], $pages),
            'html' => $html,
            'summary' => $this->summary(),
            'from' => $this->from,
            'to' => $this->to,
        ];
    }

    /** @return list<array<string, mixed>> one data array per page */
    private function section(array $section, AnalyticsScope $scope): array
    {
        return match ($section['key']) {
            'cover' => [$this->cover()],
            'contents' => [['entries' => []]],
            'key_numbers' => [$this->keyNumbers($scope)],
            'at_a_glance' => [$this->atAGlance($scope)],
            'findings' => $this->findings($scope, $section),
            'period_compare' => [$this->periodCompare($scope)],
            'booking_demand' => $this->bookingDemand($scope, $section['format']),
            'booking_heatmap' => [$this->bookingHeatmap($scope)],
            'demand_calendar' => $this->demandCalendar($scope),
            'booking_funnel' => [$this->bookingFunnel($scope)],
            'booking_outcomes' => [$this->bookingOutcomes($scope)],
            'network_growth' => [$this->networkGrowth($scope)],
            'parcel_space' => $this->parcelSpace($scope, $section['format']),
            'store_league' => $this->storeLeague($scope),
            'area_map' => $this->areaMap($scope, $section['format']),
            'service_quality' => [$this->serviceQuality($scope)],
            'money_overview' => [$this->moneyOverview($scope)],
            'money_flows' => [$this->moneyFlows($scope)],
            'credit_sales' => $this->creditSales($scope, $section['format']),
            'deferred_cod' => [$this->deferredCod($scope)],
            'audit_extract' => $this->auditExtract($scope),
            'methodology' => $this->methodology(),
            default => [],
        };
    }

    // ---- sections -------------------------------------------------------

    private function cover(): array
    {
        $previous = $this->previousDates();

        return [
            'title' => $this->report->title,
            'period' => Fmt::span($this->from, $this->to).($this->to === CarbonImmutable::now('Asia/Manila')->toDateString() ? ' (to date)' : ''),
            'compare' => $this->definition->compare ? 'Compared with '.Fmt::span(...$previous) : null,
            'place' => $this->placeName(),
            'author' => $this->report->author?->name,
            'issued' => CarbonImmutable::now('Asia/Manila')->format('j F Y, g:i A'),
            'audience' => match ($this->definition->audience) {
                ReportAudience::Internal => 'Internal: for AbotSari administrators.',
                ReportAudience::Partner => 'Written for partners. No personal names or contact details.',
                ReportAudience::Investor => 'Written for investors. Totals only: no personal names, no store names.',
            },
            'store_names' => $this->definition->showStoreNames,
            'confidential' => $this->definition->confidential,
        ];
    }

    private function keyNumbers(AnalyticsScope $scope): array
    {
        $b = $this->bookings($scope);
        $a = $this->areas($scope);
        $m = $this->money($scope);
        $s = $this->space($scope);
        $r = $this->ratings($scope);
        $space = $s['capacity'];
        $completed = (int) (((array) $b['by_status'])['completed'] ?? 0);
        $types = (array) $b['by_type'];

        return [
            'tiles' => [
                $this->tile('Bookings', Fmt::count($b['total']), $b['total'], $b['previous_total']),
                $this->tile('Shoppers who booked', Fmt::count($a['totals']['booked_shoppers']), $a['totals']['booked_shoppers'], $a['totals']['previous_booked_shoppers']),
                $this->tile('Credit sales', Fmt::peso($m['credit_sales']['total']), (float) $m['credit_sales']['total'], (float) $m['credit_sales']['previous_total']),
                $this->tile('Stores listed', Fmt::count($a['totals']['listed_stores']), note: 'of '.Fmt::count($a['totals']['stores']).' on the network'),
                $this->tile('Parcel space in use', Fmt::percent($space['held'] + $space['reserved'], $space['maximum']), note: Fmt::count($space['held'] + $space['reserved']).' of '.Fmt::count($space['maximum']).' spaces, now'),
                $this->tile('Average rating', $r['average'] === null ? '–' : number_format($r['average'], 1), note: Fmt::count($r['visible']).' visible ratings'),
            ],
            'completed' => Fmt::count($completed).' of '.Fmt::count($b['total']),
            'types' => array_map(fn (string $type): array => [
                'label' => Chart::TYPES[$type][0], 'color' => Chart::TYPES[$type][1],
                'value' => (int) ($types[$type] ?? 0), 'share' => Fmt::percent((int) ($types[$type] ?? 0), $b['total']),
            ], array_keys(Chart::TYPES)),
        ];
    }

    private function atAGlance(AnalyticsScope $scope): array
    {
        $b = $this->bookings($scope);
        $m = $this->money($scope);
        $o = $this->overview();
        $days = $this->days($this->from, $this->to);
        $byType = (array) $b['by_day_by_type'];
        $typeDays = fn (string $type): array => array_map(fn (string $d): int => (int) (((array) ($byType[$d] ?? []))[$type] ?? 0), $days);
        $network = $this->definition->area !== null ? 'whole network' : null;
        $tile = fn (string $label, string $value, array $values, string $color, ?string $note = null): array => ['label' => $label, 'value' => $value, 'values' => $values, 'color' => $color, 'note' => $note];

        return [
            'tiles' => [
                $tile('Bookings', Fmt::count($b['total']), $this->series($b['by_day'], $days), '#C64922', $this->changeText($b['total'], $b['previous_total'])),
                $tile('Walk-in', Fmt::count((int) (((array) $b['by_type'])['walk_in'] ?? 0)), $typeDays('walk_in'), Chart::TYPES['walk_in'][1]),
                $tile('Pre-scheduled', Fmt::count((int) (((array) $b['by_type'])['pre_scheduled'] ?? 0)), $typeDays('pre_scheduled'), Chart::TYPES['pre_scheduled'][1]),
                $tile('On-Demand', Fmt::count((int) (((array) $b['by_type'])['on_demand'] ?? 0)), $typeDays('on_demand'), Chart::TYPES['on_demand'][1]),
                $tile('Credit sales', Fmt::peso($m['credit_sales']['total']), $this->series($m['credit_sales']['by_day'], $days), '#8D6414', $this->changeText((float) $m['credit_sales']['total'], (float) $m['credit_sales']['previous_total'])),
                $tile('Store fees', Fmt::peso($m['store_fees']['total']), $this->series($m['store_fees']['by_day'], $days), '#00685A', Fmt::count($m['store_fees']['bookings']).' paid bookings'),
                $tile('New shoppers', Fmt::count($o['new_shoppers']), $this->series($o['shoppers_by_day'], $days), '#00685A', $network),
                $tile('New stores', Fmt::count($o['new_stores']), $this->series($o['stores_by_day'], $days), '#C64922', $network),
            ],
            'mix' => array_map(fn (string $type): array => ['label' => Chart::TYPES[$type][0], 'color' => Chart::TYPES[$type][1], 'value' => (int) (((array) $b['by_type'])[$type] ?? 0)], array_keys(Chart::TYPES)),
            'total' => Fmt::count($b['total']),
            'findings' => array_slice(array_map(fn (array $f): string => $this->findingWords($f)['headline'], $this->findingsOf($scope)), 0, 3),
            'days' => count($days),
        ];
    }

    private function findings(AnalyticsScope $scope, array $section): array
    {
        $items = array_map(function (array $finding) use ($section): array {
            $words = $this->findingWords($finding);
            $note = collect($section['finding_notes'])->firstWhere('finding', $finding['key']);
            $current = (array) ($finding['days']['current'] ?? []);

            return [
                'headline' => $note['headline'] ?? $words['headline'],
                'detail' => $words['detail'],
                'why' => $note['why'] ?? null,
                'recommendation' => $note['recommendation'] ?? null,
                'names' => $words['names'],
                'values' => $current === [] ? [] : $this->series($current, $this->days($this->from, $this->to)),
            ];
        }, $this->findingsOf($scope));

        return $items === [] ? [['items' => [], 'empty' => true]] : array_map(fn (array $chunk): array => ['items' => $chunk, 'empty' => false], array_chunk($items, 3));
    }

    private function periodCompare(AnalyticsScope $scope): array
    {
        $previous = $scope->previous();
        $b = $this->bookings($scope);
        $bp = $this->bookings($previous);
        $m = $this->money($scope);
        $mp = $this->money($previous);
        $a = $this->areas($scope);
        $r = $this->ratings($scope);
        $rp = $this->ratings($previous);
        $days = $this->days($this->from, $this->to);
        $before = $this->previousDates();
        $daysBefore = $this->days(...$before);
        $type = fn (array $set, string $key): int => (int) (((array) $set['by_type'])[$key] ?? 0);
        $status = fn (array $set, string $key): int => (int) (((array) $set['by_status'])[$key] ?? 0);
        $row = fn (string $label, float $now, float $then, string $shown, string $was, array $spark = [], array $sparkBefore = []): array => [
            'label' => $label, 'now' => $shown, 'then' => $was, 'change' => Fmt::change($now, $then), 'spark' => $spark, 'before' => $sparkBefore,
        ];

        return [
            'previous' => Fmt::span(...$before),
            'rows' => [
                $row('Bookings', $b['total'], $bp['total'], Fmt::count($b['total']), Fmt::count($bp['total']), $this->series($b['by_day'], $days), $this->series($bp['by_day'], $daysBefore)),
                ...array_map(fn (string $t): array => $row(Chart::TYPES[$t][0].' bookings', $type($b, $t), $type($bp, $t), Fmt::count($type($b, $t)), Fmt::count($type($bp, $t))), array_keys(Chart::TYPES)),
                $row('Completed bookings', $status($b, 'completed'), $status($bp, 'completed'), Fmt::count($status($b, 'completed')), Fmt::count($status($bp, 'completed'))),
                $row('Expired before an answer', $status($b, 'expired'), $status($bp, 'expired'), Fmt::count($status($b, 'expired')), Fmt::count($status($bp, 'expired'))),
                $row('Shoppers who booked', $a['totals']['booked_shoppers'], $a['totals']['previous_booked_shoppers'], Fmt::count($a['totals']['booked_shoppers']), Fmt::count($a['totals']['previous_booked_shoppers'])),
                $row('Credit sales', (float) $m['credit_sales']['total'], (float) $mp['credit_sales']['total'], Fmt::peso($m['credit_sales']['total']), Fmt::peso($mp['credit_sales']['total']), $this->series($m['credit_sales']['by_day'], $days), $this->series($mp['credit_sales']['by_day'], $daysBefore)),
                $row('Store fees', (float) $m['store_fees']['total'], (float) $mp['store_fees']['total'], Fmt::peso($m['store_fees']['total']), Fmt::peso($mp['store_fees']['total']), $this->series($m['store_fees']['by_day'], $days), $this->series($mp['store_fees']['by_day'], $daysBefore)),
                $row('COD paid to couriers', (float) $m['cod_handled']['total'], (float) $mp['cod_handled']['total'], Fmt::peso($m['cod_handled']['total']), Fmt::peso($mp['cod_handled']['total']), $this->series($m['cod_handled']['by_day'], $days), $this->series($mp['cod_handled']['by_day'], $daysBefore)),
                $row('Average rating', (float) ($r['average'] ?? 0), (float) ($rp['average'] ?? 0), $r['average'] === null ? '–' : number_format($r['average'], 2), $rp['average'] === null ? '–' : number_format($rp['average'], 2)),
                $row('Low ratings (1 or 2 stars)', $r['low'], $rp['low'], Fmt::count($r['low']), Fmt::count($rp['low'])),
            ],
        ];
    }

    private function bookingDemand(AnalyticsScope $scope, ?string $format): array
    {
        $b = $this->bookings($scope);
        $days = $this->days($this->from, $this->to);
        $daysBefore = $this->days(...$this->previousDates());
        $byType = (array) $b['by_day_by_type'];
        $series = array_map(fn (string $type): array => [
            'label' => Chart::TYPES[$type][0], 'color' => Chart::TYPES[$type][1],
            'values' => array_map(fn (string $d): int => (int) (((array) ($byType[$d] ?? []))[$type] ?? 0), $days),
        ], array_keys(Chart::TYPES));
        $previous = $this->definition->compare ? array_slice(array_pad($this->series($b['by_day'], $daysBefore), count($days), 0), 0, count($days)) : null;
        $totals = $this->series($b['by_day'], $days);
        $best = $totals === [] ? null : array_keys($totals, max($totals))[0];
        $pages = [];
        if ($format !== 'table') {
            $pages[] = [
                'kind' => 'chart',
                'labels' => array_map(fn (string $d): string => Fmt::day($d), $days),
                'series' => $series,
                'previous' => $previous,
                'total' => Fmt::count($b['total']),
                'change' => $this->definition->compare ? $this->changeText($b['total'], $b['previous_total']) : null,
                'best' => $best === null || $totals[$best] === 0 ? null : Fmt::day($days[$best]).', '.Fmt::count($totals[$best]).' bookings',
                'average' => Fmt::count(round($b['total'] / max(1, count($days)), 1)),
            ];
        }
        if ($format !== 'chart') {
            $rows = array_map(fn (string $d, int $i): array => [
                CarbonImmutable::parse($d)->format('D j M'),
                ...array_map(fn (array $s): string => Fmt::count($s['values'][$i]), $series),
                Fmt::count($totals[$i]),
                $previous === null ? null : Fmt::count($previous[$i]),
            ], $days, array_keys($days));
            foreach (array_chunk($rows, self::ROWS['landscape']) as $chunk) {
                $pages[] = ['kind' => 'table', 'rows' => $chunk, 'compare' => $previous !== null];
            }
        }

        return $pages;
    }

    private function bookingHeatmap(AnalyticsScope $scope): array
    {
        $grid = $this->memo($scope, 'hours', fn () => $this->analytics->bookingHours($scope));
        $max = max([0, ...array_merge(...array_values($grid))]);
        $peak = null;
        foreach ($grid as $day => $hours) {
            foreach ($hours as $hour => $count) {
                if ($count > 0 && ($peak === null || $count > $peak[2])) {
                    $peak = [$day, $hour, $count];
                }
            }
        }
        $hourTotals = array_map(fn (int $h): int => array_sum(array_column($grid, $h)), range(0, 23));
        $weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

        return [
            'rows' => array_map(fn (int $day): array => ['label' => substr($weekdays[$day - 1], 0, 3), 'cells' => array_map(fn (int $c): array => ['value' => $c, 'fill' => Chart::shade($c, $max), 'ink' => Chart::inkOn(Chart::shade($c, $max))], $grid[$day]), 'total' => array_sum($grid[$day])], range(1, 7)),
            'hour_totals' => $hourTotals,
            'peak' => $peak === null ? null : $weekdays[$peak[0] - 1].' at '.self::hour($peak[1]).', '.Fmt::count($peak[2]).' bookings',
            'busiest_hour' => array_sum($hourTotals) === 0 ? null : self::hour(array_keys($hourTotals, max($hourTotals))[0]),
            'quiet' => self::quietHours($hourTotals),
            'total' => Fmt::count(array_sum($hourTotals)),
        ];
    }

    private function demandCalendar(AnalyticsScope $scope): array
    {
        $b = $this->bookings($scope);
        $byDay = (array) $b['by_day'];
        $max = max([0, ...array_map('intval', array_values($byDay))]);
        $months = [];
        $cursor = CarbonImmutable::parse($this->from)->startOfMonth();
        while ($cursor->lte(CarbonImmutable::parse($this->to))) {
            $weeks = [];
            $week = array_fill(0, $cursor->isoWeekday() - 1, null);
            for ($d = $cursor; $d->month === $cursor->month; $d = $d->addDay()) {
                $date = $d->toDateString();
                $inside = $date >= $this->from && $date <= $this->to;
                $count = (int) ($byDay[$date] ?? 0);
                $week[] = ['day' => $d->day, 'count' => $inside ? $count : null, 'fill' => $inside ? Chart::shade($count, $max) : '#FFFDF7', 'ink' => $inside ? Chart::inkOn(Chart::shade($count, $max)) : '#B9B2A6'];
                if (count($week) === 7) {
                    $weeks[] = $week;
                    $week = [];
                }
            }
            if ($week !== []) {
                $weeks[] = array_pad($week, 7, null);
            }
            $months[] = ['name' => $cursor->format('F Y'), 'weeks' => $weeks];
            $cursor = $cursor->addMonthNoOverflow();
        }
        $weekdayRows = array_map(fn (array $row): array => [
            'label' => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][$row['weekday'] - 1],
            'values' => array_map(fn (string $type): int => (int) $row[$type], array_keys(Chart::TYPES)),
        ], $b['by_weekday_by_type']);
        $first = array_slice($months, 0, 2);
        $pages = [['months' => $first, 'weekdays' => $weekdayRows, 'max' => $max]];
        foreach (array_chunk(array_slice($months, 2), 3) as $chunk) {
            $pages[] = ['months' => $chunk, 'weekdays' => null, 'max' => $max];
        }

        return $pages;
    }

    private function bookingFunnel(AnalyticsScope $scope): array
    {
        $f = $this->bookings($scope)['funnel'];
        $requested = max(1, $f['requested']);
        $stage = fn (string $label, int $count, string $color): array => ['label' => $label, 'count' => Fmt::count($count), 'value' => $count, 'share' => Fmt::percent($count, $requested), 'width' => round($count * 100 / $requested, 1), 'color' => $color];

        return [
            'stages' => [
                $stage('Requested', $f['requested'], '#13261F'),
                $stage('Answered by the store', $f['answered'], '#00574B'),
                $stage('Accepted', $f['accepted'], '#2E7D6E'),
                $stage('Paid', $f['paid'], '#C64922'),
                $stage('Picked up', $f['picked_up'], '#8D6414'),
            ],
            'drops' => [
                ['label' => 'Not answered', 'parts' => [['Expired', $f['not_answered']['expired']], ['Still waiting', $f['not_answered']['waiting']], ['Withdrawn', $f['not_answered']['other']]]],
                ['label' => 'Declined by the store', 'parts' => [['Declined', $f['declined']]]],
                ['label' => 'Accepted, not paid', 'parts' => [['Waiting for payment', $f['unpaid']['waiting_payment']], ['Cancelled', $f['unpaid']['cancelled']]]],
                ['label' => 'Paid, not picked up', 'parts' => [['Parcel still held', $f['after_paid']['active']], ['Not picked up', $f['after_paid']['not_picked_up']]]],
            ],
            'pickup_rate' => Fmt::percent($f['picked_up'], $f['requested']),
        ];
    }

    private function bookingOutcomes(AnalyticsScope $scope): array
    {
        $b = $this->bookings($scope);
        $statuses = (array) $b['by_status'];
        $colors = ['completed' => '#00685A', 'active' => '#2E7D6E', 'pending' => '#A9CFC5', 'payment_required' => '#D99A2B', 'declined' => '#C64922', 'cancelled' => '#8A8F8C', 'expired' => '#B3261E'];
        $labels = ['completed' => 'Completed', 'active' => 'Parcel at the store', 'pending' => 'Waiting for the store', 'payment_required' => 'Waiting for payment', 'declined' => 'Declined', 'cancelled' => 'Cancelled', 'expired' => 'Expired'];
        $parts = array_map(fn (BookingStatus $s): array => [
            'label' => $labels[$s->value] ?? Str::headline($s->value), 'color' => $colors[$s->value] ?? '#8A8F8C',
            'value' => (int) ($statuses[$s->value] ?? 0), 'share' => Fmt::percent((int) ($statuses[$s->value] ?? 0), $b['total']),
        ], BookingStatus::cases());

        return ['parts' => $parts, 'total' => Fmt::count($b['total'])];
    }

    private function networkGrowth(AnalyticsScope $scope): array
    {
        $o = $this->overview();
        $s = $this->space($scope);
        $days = $this->days($this->from, $this->to);
        $running = function (array $added, int $end): array {
            $start = $end - array_sum($added);
            $out = [];
            foreach ($added as $v) {
                $start += $v;
                $out[] = $start;
            }

            return $out;
        };

        return [
            'shoppers' => ['total' => Fmt::count($o['shoppers']), 'new' => Fmt::count($o['new_shoppers']), 'values' => $running($this->series($o['shoppers_by_day'], $days), $o['shoppers'])],
            'stores' => ['total' => Fmt::count($o['approved_stores']), 'new' => Fmt::count($o['new_stores']), 'values' => $running($this->series($o['stores_by_day'], $days), $o['approved_stores'])],
            'first' => Fmt::day($days[0] ?? $this->from),
            'last' => Fmt::day(end($days) ?: $this->to),
            'stages' => [
                ['Listed for shoppers', $s['stages']['listed']],
                ['Approved, not listed', $s['stages']['not_listed']],
                ['Waiting for review', $s['stages']['pending_review']],
                ['Changes requested', $s['stages']['changes_requested']],
            ],
            'network' => $this->definition->area !== null,
        ];
    }

    private function parcelSpace(AnalyticsScope $scope, ?string $format): array
    {
        $s = $this->space($scope);
        $c = $s['capacity'];
        $stores = array_map(fn (array $store): array => [
            $this->storeName($store['id'], $store['name'], $store['barangay']),
            $store['barangay'] ?? '–',
            Fmt::count($store['held']).' + '.Fmt::count($store['reserved']),
            Fmt::count($store['maximum']),
            $store['maximum'] > 0 ? Fmt::percent($store['held'] + $store['reserved'], $store['maximum']) : 'not set',
        ], $s['stores']);
        $summary = [
            'capacity' => ['maximum' => $c['maximum'], 'held' => $c['held'], 'reserved' => $c['reserved'], 'free' => max(0, $c['maximum'] - $c['held'] - $c['reserved'])],
            'percent' => Fmt::percent($c['held'] + $c['reserved'], $c['maximum']),
            'bands' => [
                ['90% full or more', $s['bands']['ninety'], '#B3261E'],
                ['75 to 89%', $s['bands']['seventy_five'], '#C64922'],
                ['50 to 74%', $s['bands']['fifty'], '#D99A2B'],
                ['Under 50%', $s['bands']['under_fifty'], '#2E7D6E'],
                ['Space not set', $s['bands']['unset'], '#8A8F8C'],
            ],
            'stores' => Fmt::count(count($s['stores'])),
        ];
        if ($format === 'chart') {
            return [[...$summary, 'rows' => array_slice($stores, 0, 10), 'top' => true]];
        }
        $first = $format === 'table' ? [] : array_slice($stores, 0, 12);
        $rest = $format === 'table' ? $stores : array_slice($stores, 12);
        $pages = $format === 'table' ? [] : [[...$summary, 'rows' => $first, 'top' => true]];
        foreach (array_chunk($rest, self::ROWS['portrait']) as $chunk) {
            $pages[] = ['rows' => $chunk, 'top' => false];
        }

        return $pages === [] ? [[...$summary, 'rows' => [], 'top' => true]] : $pages;
    }

    private function storeLeague(AnalyticsScope $scope): array
    {
        $rows = array_map(fn (array $s): array => [
            'name' => $this->storeName($s['id'], $s['name'], $s['barangay']),
            'place' => trim(($s['barangay'] ?? '').($s['city'] ? ', '.$s['city'] : ''), ', ') ?: '–',
            'listed' => $s['listed'],
            'bookings' => Fmt::count($s['bookings']),
            'previous' => Fmt::count($s['previous_bookings']),
            'change' => Fmt::change($s['bookings'], $s['previous_bookings']),
            'completion' => $s['bookings'] > 0 ? Fmt::percent($s['completed'], $s['bookings']) : '–',
            'rating' => $s['rating'] === null ? '–' : number_format($s['rating'], 1).' ('.$s['ratings'].')',
            'space' => $s['maximum'] > 0 ? Fmt::percent($s['used'], $s['maximum']) : '–',
            'space_value' => $s['maximum'] > 0 ? min(100, round($s['used'] * 100 / $s['maximum'])) : 0,
            'credits' => Fmt::count($s['credits']),
            'flags' => array_values(array_filter([$s['near_full'] ? 'Near full' : null, $s['low_credit'] ? 'Low credit' : null, $s['listed'] ? null : 'Not listed'])),
        ], $this->memo($scope, 'league', fn () => $this->analytics->storeLeague($scope)));
        $chunks = array_chunk($rows, self::ROWS['landscape']);

        return $chunks === [] ? [['rows' => [], 'from' => 0, 'count' => 0]] : array_map(fn (array $chunk, int $i): array => ['rows' => $chunk, 'from' => $i * self::ROWS['landscape'], 'count' => count($rows)], $chunks, array_keys($chunks));
    }

    private function areaMap(AnalyticsScope $scope, ?string $format): array
    {
        $a = $this->areas($scope);
        $b = $this->bookings($scope);
        $byArea = (array) $b['by_area'];
        $barangay = $scope->level === 'barangay';
        if ($barangay) {
            $rows = array_map(fn (array $s): array => [
                'code' => (string) $s['id'], 'name' => $this->storeName($s['id'], $s['name'], null), 'stores' => '1', 'listed' => $s['listed'] ? 'Yes' : 'No',
                'bookings' => $s['bookings'], 'previous' => (int) (((array) ($byArea[(string) $s['id']] ?? []))['previous'] ?? 0), 'shoppers' => '–', 'sales' => '–',
            ], $a['stores']);
        } else {
            $rows = array_map(fn (array $c): array => [
                'code' => $c['code'], 'name' => $c['name'], 'stores' => Fmt::count($c['stores']), 'listed' => Fmt::count($c['listed_stores']),
                'bookings' => (int) (((array) ($byArea[$c['code']] ?? []))['bookings'] ?? 0),
                'previous' => (int) (((array) ($byArea[$c['code']] ?? []))['previous'] ?? 0),
                'shoppers' => Fmt::count($c['booked_shoppers']), 'sales' => Fmt::peso($c['credit_sales']),
            ], $a['children']);
        }
        usort($rows, fn (array $x, array $y): int => $y['bookings'] <=> $x['bookings'] ?: strcmp($x['name'], $y['name']));
        $max = max([0, ...array_column($rows, 'bookings')]);
        $fills = [];
        foreach ($rows as &$row) {
            $row['fill'] = Chart::shade($row['bookings'], $max);
            $row['change'] = Fmt::change($row['bookings'], $row['previous']);
            $row['bookings_text'] = Fmt::count($row['bookings']);
            $fills[$row['code']] = $row['fill'];
        }
        unset($row);

        $map = $this->maps->draw($scope->level, $scope->area, 560, 420);
        $dots = [];
        if ($map !== null && $barangay) {
            foreach ($a['stores'] as $s) {
                [$x, $y] = ($map['project'])((float) $s['longitude'], (float) $s['latitude']);
                $dots[] = ['x' => $x, 'y' => $y, 'listed' => $s['listed'], 'color' => $s['near_full'] ? '#C64922' : ($s['low_credit'] ? '#D99A2B' : '#00685A')];
            }
        }
        $shapes = $map === null ? [] : array_map(fn (array $area): array => ['d' => $area['d'], 'fill' => $barangay ? '#E4EFEB' : ($fills[$area['code']] ?? Chart::RAMP[0])], $map['areas']);
        $head = [
            'place' => $this->placeName(),
            'child' => $barangay ? 'Store' : Str::headline(AnalyticsScope::CHILD[$scope->levelName()]),
            'map' => $map === null ? null : ['width' => $map['width'], 'height' => $map['height'], 'shapes' => $shapes, 'dots' => $dots],
            'barangay' => $barangay,
            'compare' => $this->definition->compare,
        ];
        $budget = self::ROWS['landscape'];
        if ($format === 'table') {
            $chunks = array_chunk($rows, $budget);

            return $chunks === [] ? [[...$head, 'kind' => 'table', 'rows' => []]] : array_map(fn (array $chunk): array => [...$head, 'kind' => 'table', 'rows' => $chunk], $chunks);
        }
        $pages = [[...$head, 'kind' => 'map', 'rows' => array_slice($rows, 0, 12), 'more' => max(0, count($rows) - 12)]];
        if ($format === 'both') {
            foreach (array_chunk(array_slice($rows, 12), $budget) as $chunk) {
                $pages[] = [...$head, 'kind' => 'table', 'rows' => $chunk];
            }
        }

        return $pages;
    }

    private function serviceQuality(AnalyticsScope $scope): array
    {
        $r = $this->ratings($scope);
        $byScore = $r['by_score'];

        return [
            'average' => $r['average'] === null ? '–' : number_format($r['average'], 2),
            'total' => Fmt::count($r['total']),
            'visible' => Fmt::count($r['visible']),
            'hidden' => Fmt::count($r['hidden']),
            'low' => Fmt::count($r['low']),
            'low_share' => Fmt::percent($r['low'], $r['total']),
            'scores' => array_map(fn (int $score): array => ['label' => $score.' star'.($score === 1 ? '' : 's'), 'value' => (int) ($byScore[$score] ?? 0), 'color' => $score <= 2 ? '#B3261E' : ($score === 3 ? '#D99A2B' : '#00685A')], [5, 4, 3, 2, 1]),
            'stores' => array_map(fn (array $s): array => [$this->storeName($s['id'], $s['name'], $s['barangay']), $s['barangay'] ?? '–', Fmt::count($s['low']), $s['average'] === null ? '–' : number_format($s['average'], 2)], $r['most_low']),
        ];
    }

    private function moneyOverview(AnalyticsScope $scope): array
    {
        $m = $this->money($scope);
        $d = $m['deferred_cod'];

        return [
            'cards' => [
                ['title' => 'Credit sales', 'tone' => '#8D6414', 'value' => Fmt::peso($m['credit_sales']['total']), 'lines' => [['Purchases', Fmt::count($m['credit_sales']['purchases'])], ['Previous period', Fmt::peso($m['credit_sales']['previous_total'])]], 'what' => 'What stores paid AbotSari for parcel credits. AbotSari\'s revenue.'],
                ['title' => 'Store fees', 'tone' => '#00685A', 'value' => Fmt::peso($m['store_fees']['total']), 'lines' => [['Service fees', Fmt::peso($m['store_fees']['service_fee'])], ['COD conversion fees', Fmt::peso($m['store_fees']['cod_conversion_fee'])], ['Paid bookings', Fmt::count($m['store_fees']['bookings'])]], 'what' => 'What stores earned on paid, completed bookings. The stores\' income.'],
                ['title' => 'COD paid to couriers', 'tone' => '#C64922', 'value' => Fmt::peso($m['cod_handled']['total']), 'lines' => [['Parcels', Fmt::count($m['cod_handled']['parcels'])]], 'what' => 'Cash-on-delivery stores paid couriers for shoppers. Passing through, not income.'],
                ['title' => 'Deferred COD still owed', 'tone' => '#B3261E', 'value' => Fmt::peso((float) $d['not_yet_due'] + (float) $d['overdue'] + (float) $d['defaulted']), 'lines' => [['Not yet due', Fmt::peso($d['not_yet_due'])], ['Past due', Fmt::peso($d['overdue'])], ['Defaulted', Fmt::peso($d['defaulted'])], ['Shoppers late', Fmt::count($d['shoppers_late'])]], 'what' => 'COD stores advanced that shoppers have not repaid, as of today.'],
            ],
            'plans' => array_map(fn (array $p): array => [$p['name'], Fmt::count($p['purchases']), Fmt::peso($p['total'])], $m['credit_sales']['by_plan']),
        ];
    }

    private function moneyFlows(AnalyticsScope $scope): array
    {
        $m = $this->money($scope);
        $days = $this->days($this->from, $this->to);
        $labels = array_map(fn (string $d): string => Fmt::day($d), $days);
        $panel = fn (string $title, string $total, array $values, string $color, string $what): array => ['title' => $title, 'total' => $total, 'values' => $values, 'color' => $color, 'what' => $what];

        return [
            'labels' => $labels,
            'panels' => [
                $panel('Credit sales', Fmt::peso($m['credit_sales']['total']), $this->series($m['credit_sales']['by_day'], $days, true), '#8D6414', 'By the day a purchase was confirmed'),
                $panel('Store fees', Fmt::peso($m['store_fees']['total']), $this->series($m['store_fees']['by_day'], $days, true), '#00685A', 'By the day a paid booking was completed'),
                $panel('COD paid to couriers', Fmt::peso($m['cod_handled']['total']), $this->series($m['cod_handled']['by_day'], $days, true), '#C64922', 'By the day the courier was paid'),
            ],
        ];
    }

    private function creditSales(AnalyticsScope $scope, ?string $format): array
    {
        $m = $this->money($scope)['credit_sales'];
        $days = $this->days($this->from, $this->to);
        $byDayByPlan = (array) $m['by_day_by_plan'];
        $prices = CreditPlan::query()->withTrashed()->orderBy('price')->pluck('code')->values()->all();
        $codes = array_column($m['by_plan'], 'code');
        usort($codes, fn (string $x, string $y): int => (array_search($x, $prices, true) ?: 99) <=> (array_search($y, $prices, true) ?: 99));
        $color = fn (string $code): string => Chart::PLANS[array_search($code, $prices, true)] ?? '#8A8F8C';
        $names = array_column($m['by_plan'], 'name', 'code');
        $series = array_map(fn (string $code): array => [
            'label' => $names[$code] ?? $code, 'color' => $color($code),
            'values' => array_map(fn (string $d): float => (float) (((array) ($byDayByPlan[$d] ?? []))[$code] ?? 0), $days),
        ], $codes);
        $page = [
            'labels' => array_map(fn (string $d): string => Fmt::day($d), $days),
            'series' => $series,
            'total' => Fmt::peso($m['total']),
            'purchases' => Fmt::count($m['purchases']),
            'change' => $this->definition->compare ? $this->changeText((float) $m['total'], (float) $m['previous_total']) : null,
            'plans' => array_map(fn (array $p): array => ['name' => $p['name'], 'color' => $color($p['code']), 'purchases' => Fmt::count($p['purchases']), 'total' => Fmt::peso($p['total']), 'share' => Fmt::percent((float) $p['total'], (float) $m['total'])], $m['by_plan']),
            'chart' => $format !== 'table',
            'table' => $format !== 'chart',
        ];

        return [$page];
    }

    private function deferredCod(AnalyticsScope $scope): array
    {
        $m = $this->money($scope);
        $d = $m['deferred_cod'];
        $days = $this->days($this->from, $this->to);

        return [
            'buckets' => [
                ['Not yet due', (float) $d['not_yet_due'], '#2E7D6E'],
                ['Past due', (float) $d['overdue'], '#C64922'],
                ['Defaulted', (float) $d['defaulted'], '#B3261E'],
            ],
            'late' => Fmt::count($d['shoppers_late']),
            'cod' => ['total' => Fmt::peso($m['cod_handled']['total']), 'parcels' => Fmt::count($m['cod_handled']['parcels']), 'values' => $this->series($m['cod_handled']['by_day'], $days, true), 'labels' => array_map(fn (string $x): string => Fmt::day($x), $days)],
        ];
    }

    private function auditExtract(AnalyticsScope $scope): array
    {
        $limit = self::ROWS['landscape'] * 30;
        $logs = AuditLog::query()
            ->whereBetween('occurred_at', [$scope->from, $scope->to])
            ->whereIn('actor_user_id', fn ($q) => $q->select('id')->from('users')->where('role', UserRole::Administrator->value))
            ->with(['actor', 'subject'])
            ->orderBy('occurred_at')->orderBy('id')->limit($limit + 1)->get();
        $more = $logs->count() > $limit;
        $rows = $logs->take($limit)->map(fn (AuditLog $log): array => [
            $log->occurred_at?->timezone('Asia/Manila')->format('j M, g:i A') ?? '–',
            $log->actor?->name ?? '–',
            Str::ucfirst(str_replace(['.', '_'], [': ', ' '], $log->action)),
            $log->subject_type === null ? '–' : trim(Str::headline(class_basename($log->subject_type)).' '.($log->subject?->name ?? '#'.$log->subject_id)),
            $log->outcome === 'success' ? 'Done' : 'Refused',
        ])->all();
        $chunks = array_chunk($rows, self::ROWS['landscape']);

        return $chunks === [] ? [['rows' => [], 'more' => false, 'count' => 0]] : array_map(fn (array $chunk, int $i): array => ['rows' => $chunk, 'more' => $more && $i === count($chunks) - 1, 'count' => count($rows)], $chunks, array_keys($chunks));
    }

    /** @return list<array<string, mixed>> the general notes, then every included section's definition, about ten to a page */
    private function methodology(): array
    {
        $methods = [];
        foreach ($this->definition->included() as $section) {
            $spec = ReportCatalogue::SECTIONS[$section['key']];
            if ($spec['method'] !== null && ReportCatalogue::allows($section['key'], $this->definition->audience)) {
                $methods[$spec['title']] = $spec['method'];
            }
        }
        $first = array_slice($methods, 0, 7, true);
        $pages = [['general' => $this->generalNotes(), 'methods' => $first]];
        foreach (array_chunk(array_slice($methods, 7, null, true), 11, true) as $chunk) {
            $pages[] = ['general' => [], 'methods' => $chunk];
        }

        return $pages;
    }

    /** @return list<string> */
    private function generalNotes(): array
    {
        return [
            'Every day is a Philippine day (Asia/Manila). The period runs from 12:00 AM on the first day to 11:59 PM on the last.',
            $this->definition->compare ? 'Changes compare the period with the same number of days just before it ('.Fmt::span(...$this->previousDates()).').' : 'This report does not compare periods.',
            'Figures come from AbotSari\'s live records when the report is made. Parcel space, credits and Deferred COD owed are as they stand that day.',
            $this->definition->area === null ? 'The report covers the whole network.' : 'The report covers stores in '.$this->placeName().'.',
            $this->definition->showStoreNames ? 'Store names are shown as stores registered them.' : 'Store names are replaced by a number and their barangay.',
        ];
    }

    // ---- figures --------------------------------------------------------

    private function scope(array $section): AnalyticsScope
    {
        $pin = $section['scope'] ?? [];
        $area = isset($pin['level'], $pin['area']) && $this->places->exists((string) $pin['level'], (string) $pin['area'])
            ? ['level' => (string) $pin['level'], 'code' => (string) $pin['area']]
            : $this->definition->area;
        $list = fn (mixed $value, array $allowed): array => array_values(array_intersect(is_string($value) && $value !== '' ? explode(',', $value) : [], $allowed));

        return new AnalyticsScope(
            from: CarbonImmutable::parse($this->from, 'Asia/Manila')->startOfDay()->utc(),
            to: CarbonImmutable::parse($this->to, 'Asia/Manila')->endOfDay()->utc(),
            level: $area['level'] ?? null,
            area: $area['code'] ?? null,
            storeStatuses: $list($pin['store_status'] ?? null, AnalyticsScope::STORE_STATUSES),
            types: $list($pin['types'] ?? null, array_column(BookingType::cases(), 'value')),
            activeShoppers: ($pin['shopper_status'] ?? null) === 'active',
        );
    }

    private function memo(AnalyticsScope $scope, string $what, Closure $make): mixed
    {
        $key = $what.json_encode([$scope->from?->getTimestamp(), $scope->to?->getTimestamp(), $scope->level, $scope->area, $scope->storeStatuses, $scope->types, $scope->activeShoppers]);

        return $this->memo[$key] ??= $make();
    }

    private function bookings(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'bookings', fn () => $this->analytics->bookings($scope));
    }

    private function money(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'money', fn () => $this->analytics->money($scope));
    }

    private function areas(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'areas', fn () => $this->analytics->areas($scope));
    }

    private function space(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'space', fn () => $this->analytics->space($scope));
    }

    private function ratings(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'ratings', fn () => $this->analytics->ratings($scope));
    }

    private function findingsOf(AnalyticsScope $scope): array
    {
        return $this->memo($scope, 'findings', fn () => $this->analytics->findings($scope));
    }

    private function overview(): array
    {
        return $this->memo[$this->from.$this->to.'overview'] ??= $this->analytics->overview(
            CarbonImmutable::parse($this->from, 'Asia/Manila')->startOfDay()->utc(),
            CarbonImmutable::parse($this->to, 'Asia/Manila')->endOfDay()->utc(),
        );
    }

    // ---- words and helpers ----------------------------------------------

    /** @return array{headline: string, detail: string, names: list<string>} a finding as the report says it */
    private function findingWords(array $f): array
    {
        $names = array_map(fn (array $s): string => $this->storeName((int) $s['id'], $s['name'] ?? null, $s['barangay'] ?? null), $f['stores'] ?? []);
        $areas = array_column($f['areas'] ?? [], 'name');
        $count = (int) $f['count'];
        $pct = $f['change_pct'] === null ? null : abs((float) $f['change_pct']);

        return match ($f['key']) {
            'near_full' => ['headline' => $count.' '.Str::plural('store', $count).' at 90% of parcel space or more', 'detail' => 'Held and reserved parcels fill nine tenths of their space or more. Shoppers nearby may see them as full.', 'names' => $names],
            'unanswered_on_demand' => ['headline' => $count.' On-Demand '.Str::plural('request', $count).' went unanswered', 'detail' => 'No store accepted or declined them before they expired'.($pct === null ? '.' : ', '.($f['change_pct'] >= 0 ? 'up ' : 'down ').$pct.'% on the previous period.'), 'names' => []],
            'shoppers_outgrowing_stores' => ['headline' => 'Shoppers grew faster than stores in '.$count.' '.Str::plural('area', $count), 'detail' => 'More shoppers booked in '.implode(', ', $areas).', and no new store joined there.', 'names' => []],
            'fastest_growing_type' => ['headline' => (Chart::TYPES[$f['type']][0] ?? 'A booking type').' bookings grew '.$pct.'%', 'detail' => Fmt::count($count).' bookings in the period. The fastest-growing booking type.', 'names' => []],
            'low_credit' => ['headline' => $count.' '.Str::plural('store', $count).' low on credits', 'detail' => 'They may stop taking bookings when their parcel credits run out.', 'names' => $names],
            default => ['headline' => Str::headline($f['key']), 'detail' => '', 'names' => $names],
        };
    }

    private function storeName(int $id, ?string $name, ?string $barangay): string
    {
        if ($this->definition->showStoreNames) {
            return (string) $name;
        }
        $this->hidden[$id] ??= count($this->hidden) + 1;

        return 'Store '.$this->hidden[$id].($barangay ? ', '.$barangay : '');
    }

    private function placeName(): string
    {
        $area = $this->definition->area;
        if ($area === null) {
            return 'Whole network';
        }

        return implode(', ', array_reverse(array_column($this->places->path($area['code']), 'name'))) ?: $area['code'];
    }

    private function tile(string $label, string $value, ?float $current = null, ?float $previous = null, ?string $note = null): array
    {
        return [
            'label' => $label,
            'value' => $value,
            'change' => $current !== null && $previous !== null && $this->definition->compare ? Fmt::change($current, $previous) : null,
            'note' => $note,
        ];
    }

    private function changeText(float $current, float $previous): ?string
    {
        if (! $this->definition->compare) {
            return null;
        }
        $change = Fmt::change($current, $previous);

        return $change['tone'] === 'new' ? 'new this period' : $change['text'].' on the previous period';
    }

    /** @return array{0: string, 1: string} the same-length span just before the period */
    private function previousDates(): array
    {
        $from = CarbonImmutable::parse($this->from);
        $length = $from->diffInDays(CarbonImmutable::parse($this->to)) + 1;

        return [$from->subDays((int) $length)->toDateString(), $from->subDay()->toDateString()];
    }

    /** @return list<string> every Manila date from `from` to `to` */
    private function days(string $from, string $to): array
    {
        $days = [];
        for ($d = CarbonImmutable::parse($from); $d->toDateString() <= $to; $d = $d->addDay()) {
            $days[] = $d->toDateString();
        }

        return $days;
    }

    /** @return list<int|float> a day-keyed map's values on each of `days`, zero where missing */
    private function series(mixed $map, array $days, bool $money = false): array
    {
        $map = (array) $map;

        return array_map(fn (string $d): int|float => $money ? (float) ($map[$d] ?? 0) : (int) ($map[$d] ?? 0), $days);
    }

    private static function hour(int $hour): string
    {
        return ($hour % 12 === 0 ? 12 : $hour % 12).($hour < 12 ? ' AM' : ' PM');
    }

    /** The longest run of hours with no bookings at all, or null when every hour has some. */
    private static function quietHours(array $totals): ?string
    {
        $best = null;
        $run = null;
        foreach ($totals as $h => $count) {
            if ($count !== 0) {
                $run = null;

                continue;
            }
            $run ??= $h;
            if ($best === null || $h - $run > $best[1] - $best[0]) {
                $best = [$run, $h];
            }
        }

        return $best === null || array_sum($totals) === 0 ? null : self::hour($best[0]).' to '.self::hour(($best[1] + 1) % 24);
    }

    /** A plain-text summary to paste into a message: the headline figures and findings. */
    private function summary(): string
    {
        $scope = $this->scope(['scope' => null]);
        $b = $this->bookings($scope);
        $m = $this->money($scope);
        $lines = [
            $this->report->title.', '.Fmt::span($this->from, $this->to).' ('.$this->placeName().')',
            'Bookings: '.Fmt::count($b['total']).($this->definition->compare ? ' ('.Fmt::change($b['total'], $b['previous_total'])['text'].')' : ''),
            'Completed: '.Fmt::count((int) (((array) $b['by_status'])['completed'] ?? 0)),
            'Credit sales: '.Fmt::peso($m['credit_sales']['total']),
            'Store fees: '.Fmt::peso($m['store_fees']['total']),
        ];
        foreach (array_slice($this->findingsOf($scope), 0, 3) as $f) {
            $lines[] = '- '.$this->findingWords($f)['headline'];
        }

        return implode("\n", $lines);
    }
}
