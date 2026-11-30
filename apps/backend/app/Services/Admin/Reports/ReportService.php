<?php

namespace App\Services\Admin\Reports;

use App\Actions\Support\RunIdempotently;
use App\Data\ReportDefinition;
use App\Enums\ReportFrequency;
use App\Enums\ReportStatus;
use App\Exceptions\BusinessRuleException;
use App\Jobs\RenderReport;
use App\Models\AdminReport;
use App\Models\AdminReportPin;
use App\Models\AdminReportSchedule;
use App\Models\User;
use App\Services\Admin\AdminActivityRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Every change to reports, schedules and pins: drafts, building a PDF, repeating it, pinning views. */
final class ReportService
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly AdminActivityRecorder $activity) {}

    public function create(User $admin, array $input, string $key): AdminReport
    {
        /** @var AdminReport */
        return $this->idempotency->model($admin, 'admin.report.create', $key, $input, function () use ($admin, $input): AdminReport {
            [$template, $definition, $step] = $this->startingPoint($admin, $input);
            $report = AdminReport::create([
                'created_by_user_id' => $admin->id,
                'title' => $input['title'],
                'template' => $template,
                'definition' => $definition->toArray(),
                'step' => $step,
                'status' => ReportStatus::Draft,
            ]);
            $this->activity->audit($admin, $report, 'report.created', ['template' => $template]);

            return $report;
        });
    }

    public function update(AdminReport $report, array $input): AdminReport
    {
        return DB::transaction(function () use ($report, $input): AdminReport {
            $locked = AdminReport::query()->lockForUpdate()->findOrFail($report->id);
            if (! in_array($locked->status, [ReportStatus::Draft, ReportStatus::Failed], true)) {
                throw new BusinessRuleException('REPORT_NOT_EDITABLE', 'This report is already being made, so it can\'t be changed.', 409);
            }
            $locked->fill([
                'title' => $input['title'] ?? $locked->title,
                'step' => $input['step'] ?? $locked->step,
                'definition' => isset($input['definition']) ? ReportDefinition::fromArray($input['definition'])->toArray() : $locked->definition,
                // An edited failed report is a draft again, and its period is worked out afresh.
                'status' => ReportStatus::Draft,
                'error' => null,
                'period_from' => null,
                'period_to' => null,
            ])->save();

            return $locked;
        });
    }

    public function delete(User $admin, AdminReport $report): void
    {
        DB::transaction(function () use ($admin, $report): void {
            $locked = AdminReport::query()->lockForUpdate()->findOrFail($report->id);
            if (! in_array($locked->status, [ReportStatus::Draft, ReportStatus::Failed], true)) {
                throw new BusinessRuleException('REPORT_NOT_DELETABLE', 'Only drafts and reports that failed to build can be deleted.', 409);
            }
            $this->activity->audit($admin, $locked, 'report.deleted', ['title' => $locked->title]);
            $locked->delete();
        });
    }

    /** Freezes the period, marks the report building and queues the PDF. A failed report is retried the same way. */
    public function generate(User $admin, AdminReport $report, string $key): AdminReport
    {
        /** @var AdminReport */
        return $this->idempotency->model($admin, 'admin.report.generate', $key, ['report_id' => $report->id], function () use ($report): AdminReport {
            $locked = AdminReport::query()->lockForUpdate()->findOrFail($report->id);
            if (! in_array($locked->status, [ReportStatus::Draft, ReportStatus::Failed], true)) {
                throw new BusinessRuleException('REPORT_ALREADY_MADE', 'This report is already being made.', 409);
            }
            $definition = ReportDefinition::fromArray($locked->definition);
            $definition->assertAllowed();
            if ($definition->included() === []) {
                throw new BusinessRuleException('REPORT_EMPTY', 'Turn on at least one section first.', 422);
            }
            [$from, $to] = $definition->period();
            $locked->update(['status' => ReportStatus::Building, 'period_from' => $from, 'period_to' => $to, 'progress' => ['done' => 0, 'total' => count($definition->included()), 'label' => null], 'error' => null]);
            RenderReport::dispatch($locked->id)->afterCommit();

            return $locked;
        });
    }

    public function createSchedule(User $admin, array $input, string $key): AdminReportSchedule
    {
        /** @var AdminReportSchedule */
        return $this->idempotency->model($admin, 'admin.report-schedule.create', $key, $input, function () use ($admin, $input): AdminReportSchedule {
            $report = AdminReport::query()->findOrFail($input['report_id']);
            if (! $admin->can('view', $report)) {
                throw new BusinessRuleException('REPORT_NOT_FOUND', 'That report isn\'t yours to schedule.', 404);
            }
            $frequency = ReportFrequency::from($input['frequency']);
            $definition = ReportDefinition::fromArray($report->definition)->with(['period' => ['preset' => ReportDefinition::presetFor($frequency), 'from' => null, 'to' => null]]);
            $definition->assertAllowed();
            $schedule = AdminReportSchedule::create([
                'created_by_user_id' => $admin->id,
                'title' => $report->title,
                'template' => $report->template,
                'definition' => $definition->toArray(),
                'frequency' => $frequency,
                'day' => (int) $input['day'],
                'time' => $input['time'],
                'recipients' => array_values(array_map('intval', $input['recipients'])),
                'active' => true,
                'next_run_at' => self::nextRun($frequency, (int) $input['day'], $input['time']),
            ]);
            $this->activity->audit($admin, $schedule, 'report_schedule.created', ['frequency' => $frequency->value]);

            return $schedule;
        });
    }

    public function updateSchedule(User $admin, AdminReportSchedule $schedule, array $input): AdminReportSchedule
    {
        return DB::transaction(function () use ($admin, $schedule, $input): AdminReportSchedule {
            $locked = AdminReportSchedule::query()->lockForUpdate()->findOrFail($schedule->id);
            $frequency = isset($input['frequency']) ? ReportFrequency::from($input['frequency']) : $locked->frequency;
            $day = (int) ($input['day'] ?? $locked->day);
            if ($frequency === ReportFrequency::Weekly && $day > 7) {
                throw new BusinessRuleException('REPORT_SCHEDULE_DAY', 'A weekly schedule runs on a weekday, 1 (Monday) to 7 (Sunday).', 422);
            }
            $time = $input['time'] ?? $locked->time;
            $locked->fill([
                'frequency' => $frequency,
                'day' => $day,
                'time' => $time,
                'recipients' => isset($input['recipients']) ? array_values(array_map('intval', $input['recipients'])) : $locked->recipients,
                'active' => $input['active'] ?? $locked->active,
                'definition' => ReportDefinition::fromArray($locked->definition)->with(['period' => ['preset' => ReportDefinition::presetFor($frequency), 'from' => null, 'to' => null]])->toArray(),
                'next_run_at' => self::nextRun($frequency, $day, $time),
            ]);
            $changed = array_keys($locked->getDirty());
            $locked->save();
            $this->activity->audit($admin, $locked, 'report_schedule.updated', ['fields' => array_values(array_diff($changed, ['definition', 'next_run_at']))]);

            return $locked;
        });
    }

    public function deleteSchedule(User $admin, AdminReportSchedule $schedule): void
    {
        DB::transaction(function () use ($admin, $schedule): void {
            $this->activity->audit($admin, $schedule, 'report_schedule.deleted', ['title' => $schedule->title]);
            $schedule->delete();
        });
    }

    /**
     * Starts each schedule that is due: a new report covering the period just ended, built in the
     * background and mailed as a link to the schedule's recipients when it is ready.
     *
     * @return int how many reports were started
     */
    public function runDueSchedules(?CarbonImmutable $now = null): int
    {
        $now ??= CarbonImmutable::now();
        $started = 0;
        // A deactivated administrator's schedules stop with them.
        $due = AdminReportSchedule::query()->where('active', true)->where('next_run_at', '<=', $now)
            ->whereHas('author', fn ($author) => $author->where('is_active', true))->pluck('id');
        foreach ($due as $id) {
            $started += DB::transaction(function () use ($id, $now): int {
                $schedule = AdminReportSchedule::query()->lockForUpdate()->find($id);
                if ($schedule === null || ! $schedule->active || $schedule->next_run_at->gt($now)) {
                    return 0;
                }
                $definition = ReportDefinition::fromArray($schedule->definition);
                [$from, $to] = $definition->period($now);
                $report = AdminReport::create([
                    'created_by_user_id' => $schedule->created_by_user_id,
                    'schedule_id' => $schedule->id,
                    'title' => $schedule->title.', '.CarbonImmutable::parse($from)->format('j M').' to '.CarbonImmutable::parse($to)->format('j M Y'),
                    'template' => $schedule->template,
                    'definition' => $definition->toArray(),
                    'step' => 4,
                    'status' => ReportStatus::Building,
                    'period_from' => $from,
                    'period_to' => $to,
                    'progress' => ['done' => 0, 'total' => count($definition->included()), 'label' => null],
                ]);
                $schedule->update(['last_run_at' => $now, 'next_run_at' => self::nextRun($schedule->frequency, $schedule->day, $schedule->time, $now)]);
                RenderReport::dispatch($report->id)->afterCommit();

                return 1;
            });
        }

        return $started;
    }

    public function pin(User $admin, array $input, string $key): AdminReportPin
    {
        /** @var AdminReportPin */
        return $this->idempotency->model($admin, 'admin.report-pin.create', $key, $input, fn (): AdminReportPin => AdminReportPin::create([
            'user_id' => $admin->id,
            'section' => $input['section'],
            'label' => $input['label'],
            'scope' => array_filter((array) ($input['scope'] ?? []), fn ($v) => $v !== null && $v !== ''),
            'note' => array_filter([...((array) ($input['note'] ?? [])), 'finding' => $input['finding'] ?? null]) ?: null,
        ]));
    }

    /**
     * The next time a schedule runs after `after`, in Manila time: weekly on ISO weekday `day`,
     * monthly on day `day`, quarterly on day `day` of January, April, July and October.
     */
    public static function nextRun(ReportFrequency $frequency, int $day, string $time, ?CarbonImmutable $after = null): CarbonImmutable
    {
        $now = ($after ?? CarbonImmutable::now())->timezone('Asia/Manila');
        [$hour, $minute] = array_map('intval', explode(':', $time));
        $at = fn (CarbonImmutable $date): CarbonImmutable => $date->setTime($hour, $minute);
        $candidate = match ($frequency) {
            ReportFrequency::Weekly => $at($now->startOfWeek(CarbonImmutable::MONDAY)->addDays($day - 1)),
            ReportFrequency::Monthly => $at($now->startOfMonth()->setDay($day)),
            ReportFrequency::Quarterly => $at($now->firstOfQuarter()->setDay($day)),
        };
        while ($candidate->lte($now)) {
            $candidate = match ($frequency) {
                ReportFrequency::Weekly => $candidate->addWeek(),
                ReportFrequency::Monthly => $at($candidate->startOfMonth()->addMonthNoOverflow()->setDay($day)),
                ReportFrequency::Quarterly => $at($candidate->startOfMonth()->addMonthsNoOverflow(3)->setDay($day)),
            };
        }

        return $candidate->utc();
    }

    /** @return array{0: string, 1: ReportDefinition, 2: int} the template name, the first settings, and the step the builder opens at */
    private function startingPoint(User $admin, array $input): array
    {
        if ($input['template'] === 'pinned') {
            $pins = AdminReportPin::query()->where('user_id', $admin->id)->whereIn('id', $input['pin_ids'])->orderBy('id')->get();
            if ($pins->isEmpty()) {
                throw new BusinessRuleException('REPORT_PINS_MISSING', 'None of those pinned views are yours any more.', 422);
            }
            $sections = [['key' => 'cover', 'on' => true], ...$pins->map(fn (AdminReportPin $pin): array => self::pinnedSection($pin))->all(), ['key' => 'methodology', 'on' => true]];

            return ['pinned', ReportDefinition::fromArray(['audience' => 'internal', 'sections' => $sections]), 2];
        }
        if ($input['template'] === 'view') {
            $view = $input['view'];

            return ['view', ReportDefinition::fromArray([
                'audience' => 'internal',
                'period' => ['preset' => 'custom', 'from' => $view['from'], 'to' => $view['to']],
                'area' => isset($view['scope']['level'], $view['scope']['area']) ? ['level' => $view['scope']['level'], 'code' => $view['scope']['area']] : null,
                'sections' => [
                    ['key' => 'cover', 'on' => true],
                    ...array_map(fn (string $key): array => ['key' => $key, 'on' => true, 'scope' => array_diff_key((array) ($view['scope'] ?? []), ['level' => 1, 'area' => 1]) ?: null], array_values(array_unique($view['sections']))),
                    ['key' => 'methodology', 'on' => true],
                ],
            ]), 4];
        }

        return [$input['template'], ReportDefinition::forTemplate($input['template']), 2];
    }

    /** A pinned view as a report section: its own filters, its label, and a finding's note. */
    public static function pinnedSection(AdminReportPin $pin): array
    {
        $note = (array) ($pin->note ?? []);
        $finding = $note['finding'] ?? null;
        unset($note['finding']);

        return [
            'key' => $pin->section,
            'on' => true,
            'label' => $pin->label,
            'scope' => $pin->scope ?: null,
            'note' => $finding === null ? ($note ?: null) : null,
            'finding_notes' => $finding === null || $note === [] ? [] : [['finding' => $finding, ...$note]],
        ];
    }
}
