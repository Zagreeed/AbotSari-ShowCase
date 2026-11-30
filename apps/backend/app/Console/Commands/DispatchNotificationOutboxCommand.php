<?php

namespace App\Console\Commands;

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Models\OperationalHeartbeat;
use Illuminate\Console\Command;

class DispatchNotificationOutboxCommand extends Command
{
    protected $signature = 'notifications:dispatch-outbox {--limit=100}';

    protected $description = 'Dispatch due notification outbox events';

    public function handle(DispatchNotificationOutbox $action): int
    {
        OperationalHeartbeat::updateOrCreate(['name' => 'queue'], ['last_seen_at' => now(), 'metadata' => ['command' => $this->getName()]]);
        $this->info("Dispatched {$action->handleDue((int) $this->option('limit'))} outbox event(s).");

        return self::SUCCESS;
    }
}
