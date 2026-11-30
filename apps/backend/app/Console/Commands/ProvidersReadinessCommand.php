<?php

namespace App\Console\Commands;

use App\Services\Providers\ProviderReadinessService;
use Illuminate\Console\Command;

final class ProvidersReadinessCommand extends Command
{
    protected $signature = 'providers:readiness';

    protected $description = 'Report sanitized managed-provider readiness';

    public function handle(ProviderReadinessService $readiness): int
    {
        $checks = $readiness->checks();
        foreach ($checks as $check) {
            $this->line((string) json_encode($check, JSON_UNESCAPED_SLASHES));
        }

        return collect($checks)->every(fn (array $check): bool => $check['status'] === 'ready') ? self::SUCCESS : self::FAILURE;
    }
}
