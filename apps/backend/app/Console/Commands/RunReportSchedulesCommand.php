<?php

namespace App\Console\Commands;

use App\Services\Admin\Reports\ReportService;
use Illuminate\Console\Command;

class RunReportSchedulesCommand extends Command
{
    protected $signature = 'reports:run-schedules';

    protected $description = 'Start the scheduled reports that are due; each builds in the background and mails its recipients a link';

    public function handle(ReportService $reports): int
    {
        $this->info("Started {$reports->runDueSchedules()} scheduled report(s).");

        return self::SUCCESS;
    }
}
