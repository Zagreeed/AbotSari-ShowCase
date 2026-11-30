<?php

namespace App\Console\Commands;

use App\Models\OperationalHeartbeat;
use Illuminate\Console\Command;

class RecordOperationalHeartbeatCommand extends Command
{
    protected $signature = 'operations:heartbeat {name=scheduler}';

    protected $description = 'Record a sanitized operational heartbeat';

    public function handle(): int
    {
        OperationalHeartbeat::updateOrCreate(['name' => (string) $this->argument('name')], ['last_seen_at' => now()]);

        return self::SUCCESS;
    }
}
