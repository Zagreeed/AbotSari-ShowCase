<?php

namespace App\Console\Commands;

use App\Enums\OutboxStatus;
use App\Models\OutboxEvent;
use Illuminate\Console\Command;

class RetryOutboxCommand extends Command
{
    protected $signature = 'outbox:retry {id? : A dead-letter event ID; omit to retry all dead letters}';

    protected $description = 'Safely return dead-letter outbox events to the pending queue';

    public function handle(): int
    {
        $query = OutboxEvent::query()->where('status', OutboxStatus::DeadLetter->value);
        if ($this->argument('id')) {
            $query->whereKey((int) $this->argument('id'));
        } elseif (! $this->confirm('Retry every dead-letter outbox event?', false)) {
            return self::FAILURE;
        }
        $count = $query->update([
            'status' => OutboxStatus::Pending->value,
            'attempts' => 0,
            'available_at' => now(),
            'processing_started_at' => null,
            'dead_lettered_at' => null,
            'last_error' => null,
            'processed_at' => null,
        ]);
        $this->info("Queued {$count} outbox event(s) for retry.");

        return self::SUCCESS;
    }
}
