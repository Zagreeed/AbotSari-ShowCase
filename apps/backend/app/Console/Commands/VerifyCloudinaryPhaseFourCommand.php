<?php

namespace App\Console\Commands;

use App\Services\Files\CloudinaryPhaseFourVerification;
use Illuminate\Console\Command;
use Throwable;

final class VerifyCloudinaryPhaseFourCommand extends Command
{
    protected $signature = 'private-files:cloudinary-phase4-verify {action : smoke or reconcile}';

    protected $description = 'Run the guarded, staging-only Cloudinary Phase 4 operational verification';

    public function handle(CloudinaryPhaseFourVerification $verification): int
    {
        $action = (string) $this->argument('action');
        if (! in_array($action, ['smoke', 'reconcile'], true)) {
            $this->line(json_encode(['status' => 'failed', 'reason' => 'phase4_action_invalid'], JSON_THROW_ON_ERROR));

            return self::FAILURE;
        }

        try {
            $result = $action === 'smoke' ? $verification->smoke() : $verification->reconcile();
            $this->line(json_encode($result, JSON_THROW_ON_ERROR));

            return ($result['status'] ?? null) === 'passed' ? self::SUCCESS : self::FAILURE;
        } catch (Throwable $exception) {
            $reason = str_starts_with($exception->getMessage(), 'phase4_')
                ? $exception->getMessage()
                : 'phase4_verification_failed';
            $this->line(json_encode(['status' => 'failed', 'reason' => $reason], JSON_THROW_ON_ERROR));

            return self::FAILURE;
        }
    }
}
