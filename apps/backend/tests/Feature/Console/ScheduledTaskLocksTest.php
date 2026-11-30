<?php

use Illuminate\Console\Scheduling\Schedule;

it('lets a killed scheduled run block its task for minutes, not a day', function () {
    $guarded = collect(app(Schedule::class)->events())->filter->withoutOverlapping;

    expect($guarded)->not->toBeEmpty();
    $guarded->each(fn ($event) => expect($event->expiresAt)->toBeLessThanOrEqual(5, $event->command));
});
