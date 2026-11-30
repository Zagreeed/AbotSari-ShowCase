<?php

namespace App\Services\Providers;

use App\Contracts\PrivateFileStore;
use App\Models\OperationalHeartbeat;
use Google\Auth\ApplicationDefaultCredentials;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Resend\Client;
use Throwable;

final class ProviderReadinessService
{
    public function __construct(private PrivateFileStore $privateFiles) {}

    /** @return list<array{component: string, status: string, reason_code: string}> */
    public function checks(): array
    {
        return [
            $this->database(),
            $this->queue(),
            $this->outbox(),
            $this->mail(),
            $this->push(),
            $this->privateFiles->readiness(),
        ];
    }

    public function ready(): bool
    {
        return collect($this->checks())->every(fn (array $check): bool => $check['status'] === 'ready');
    }

    private function database(): array
    {
        try {
            DB::select('select 1');

            return $this->result('database', true, 'connected', 'connection_failed');
        } catch (Throwable) {
            return $this->result('database', false, 'connected', 'connection_failed');
        }
    }

    private function queue(): array
    {
        $connection = (string) config('queue.default');
        if (! array_key_exists($connection, (array) config('queue.connections'))) {
            return $this->result('queue', false, 'configured', 'connection_not_configured');
        }
        if ($connection !== 'database') {
            return $this->result('queue', true, 'configured', 'heartbeat_stale');
        }

        try {
            $heartbeat = OperationalHeartbeat::query()->find('queue');
            $ready = $heartbeat?->last_seen_at?->gte(now()->subMinutes(5)) ?? false;

            return $this->result('queue', $ready, 'heartbeat_recent', 'heartbeat_stale');
        } catch (Throwable) {
            return $this->result('queue', false, 'heartbeat_recent', 'heartbeat_unavailable');
        }
    }

    private function outbox(): array
    {
        try {
            $ready = Schema::hasTable('outbox_events');

            return $this->result('outbox', $ready, 'table_accessible', 'table_unavailable');
        } catch (Throwable) {
            return $this->result('outbox', false, 'table_accessible', 'table_unavailable');
        }
    }

    private function mail(): array
    {
        $mailer = (string) config('mail.default');
        if (! array_key_exists($mailer, (array) config('mail.mailers'))) {
            return $this->result('mail', false, 'configured', 'mailer_not_configured');
        }
        if ($mailer !== 'resend') {
            return $this->result('mail', true, 'configured', 'configuration_invalid');
        }
        $ready = filled(config('services.resend.key'))
            && filled(config('mail.from.address'))
            && ! str_ends_with(strtolower((string) config('mail.from.address')), '@example.com')
            && class_exists(Client::class);

        return $this->result('mail', $ready, 'configured', 'configuration_invalid');
    }

    private function push(): array
    {
        if (config('services.fcm.driver') !== 'fcm') {
            return $this->result('push', true, 'disabled', 'adc_unresolvable');
        }
        if (blank(config('services.fcm.project_id'))) {
            return $this->result('push', false, 'adc_resolvable', 'configuration_invalid');
        }

        try {
            ApplicationDefaultCredentials::getCredentials('https://www.googleapis.com/auth/firebase.messaging');

            return $this->result('push', true, 'adc_resolvable', 'adc_unresolvable');
        } catch (Throwable) {
            return $this->result('push', false, 'adc_resolvable', 'adc_unresolvable');
        }
    }

    private function result(string $component, bool $ready, string $readyReason, string $failureReason): array
    {
        return ['component' => $component, 'status' => $ready ? 'ready' : 'not_ready', 'reason_code' => $ready ? $readyReason : $failureReason];
    }
}
