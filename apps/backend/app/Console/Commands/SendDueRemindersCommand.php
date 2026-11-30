<?php

namespace App\Console\Commands;

use App\Actions\Notification\SendDueReminders;
use Illuminate\Console\Command;

class SendDueRemindersCommand extends Command
{
    protected $signature = 'notifications:send-reminders';

    protected $description = 'Send due deadline, pickup, rating, credit and capacity reminders';

    public function handle(SendDueReminders $action): int
    {
        $this->info("Sent {$action->handleDue()} reminder(s).");

        return self::SUCCESS;
    }
}
