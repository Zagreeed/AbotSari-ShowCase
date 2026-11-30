<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Locks expire after 5 minutes, not the 24-hour default: a run killed mid-way never releases its
// lock, and the outbox already recovers stalled work after 5 minutes.
Schedule::command('bookings:expire')->everyMinute()->withoutOverlapping(5);
Schedule::command('notifications:dispatch-outbox')->everyTenSeconds()->withoutOverlapping(5);
Schedule::command('notifications:send-reminders')->everyMinute()->withoutOverlapping(5);
Schedule::command('operations:heartbeat scheduler')->everyMinute()->withoutOverlapping(5);
Schedule::command('reports:run-schedules')->everyMinute()->withoutOverlapping(5);
// Every admin sign-in mints an 8-hour token; closed tabs leave the expired rows behind.
Schedule::command('sanctum:prune-expired --hours=24')->daily();
