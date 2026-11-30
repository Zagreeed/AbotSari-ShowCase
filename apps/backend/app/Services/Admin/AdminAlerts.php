<?php

namespace App\Services\Admin;

use App\Models\OperationalHeartbeat;
use App\Models\OutboxEvent;
use App\Services\Operations\SanitizeOperationalData;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** The server alerts the console shows: failed jobs, stuck or dead outbox events, and stale heartbeats. */
final class AdminAlerts
{
    /** A heartbeat older than this many minutes is stale. */
    public const HEARTBEAT_STALE_MINUTES = 5;

    public function __construct(private readonly SanitizeOperationalData $sanitizer) {}

    /** @return Collection<int, array{id: string, severity: string, type: string, message: string, context: array<string, mixed>, occurred_at: string|null}> newest first */
    public function all(): Collection
    {
        $alerts = collect();
        DB::table('failed_jobs')->select(['id', 'uuid', 'connection', 'queue', 'failed_at'])->latest('failed_at')->limit(100)->get()
            ->each(fn ($job) => $alerts->push([
                'id' => "failed-job:{$job->id}", 'severity' => 'error', 'type' => 'failed_job',
                'message' => 'A queued job failed. Inspect protected logs using its UUID.',
                'context' => ['uuid' => $job->uuid, 'connection' => $job->connection, 'queue' => $job->queue],
                'occurred_at' => Carbon::parse($job->failed_at)->toIso8601String(),
            ]));
        OutboxEvent::query()->where(function ($query): void {
            $query->where('status', 'dead_letter')
                ->orWhere(fn ($stale) => $stale->whereIn('status', ['pending', 'failed'])->where('available_at', '<', now()->subMinutes(15)))
                ->orWhere(fn ($processing) => $processing->where('status', 'processing')->where('processing_started_at', '<', now()->subMinutes(5)));
        })->latest('id')->limit(100)->get()->each(fn ($event) => $alerts->push([
            'id' => "outbox:{$event->id}",
            'severity' => $event->status->value === 'dead_letter' ? 'error' : 'warning',
            'type' => $event->status->value === 'dead_letter' ? 'dead_letter' : 'stale_outbox',
            'message' => $this->sanitizer->text($event->last_error) ?? 'An outbox event is stale.',
            'context' => ['event_id' => (int) $event->id, 'event_type' => $event->event_type, 'attempts' => (int) $event->attempts],
            'occurred_at' => ($event->dead_lettered_at ?? $event->available_at)?->toIso8601String(),
        ]));
        foreach (['scheduler', 'queue'] as $name) {
            $heartbeat = $this->heartbeat($name);
            if ($heartbeat['stale']) {
                $alerts->push([
                    'id' => "heartbeat:{$name}", 'severity' => 'warning', 'type' => "{$name}_heartbeat_stale",
                    'message' => ucfirst($name).' heartbeat has not been observed recently.',
                    'context' => ['last_seen_at' => $heartbeat['last_seen_at']],
                    'occurred_at' => $heartbeat['last_seen_at'],
                ]);
            }
        }

        return $alerts->sortByDesc('occurred_at')->values();
    }

    /** @return array{last_seen_at: string|null, stale: bool} */
    public function heartbeat(string $name): array
    {
        $lastSeen = OperationalHeartbeat::find($name)?->last_seen_at;

        return [
            'last_seen_at' => $lastSeen?->toIso8601String(),
            'stale' => ! $lastSeen || $lastSeen->lt(now()->subMinutes(self::HEARTBEAT_STALE_MINUTES)),
        ];
    }
}
