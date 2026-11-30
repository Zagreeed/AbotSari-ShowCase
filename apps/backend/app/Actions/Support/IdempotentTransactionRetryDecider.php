<?php

namespace App\Actions\Support;

use Illuminate\Container\Container;
use Illuminate\Contracts\Database\ConcurrencyErrorDetector as ConcurrencyErrorDetectorContract;
use Illuminate\Contracts\Database\LostConnectionDetector as LostConnectionDetectorContract;
use Illuminate\Database\ConcurrencyErrorDetector;
use Illuminate\Database\LostConnectionDetector;
use Throwable;

final class IdempotentTransactionRetryDecider
{
    public function shouldRetry(Throwable $exception): bool
    {
        return $this->concurrencyErrors()->causedByConcurrencyError($exception)
            || $this->isTiDbWholeTransactionConflict($exception)
            || $this->isLostConnection($exception);
    }

    public function isLostConnection(Throwable $exception): bool
    {
        return $this->lostConnections()->causedByLostConnection($exception);
    }

    private function isTiDbWholeTransactionConflict(Throwable $exception): bool
    {
        $message = $exception->getMessage();

        if (preg_match('/(?:General error:\s*|ERROR\s+)8005\b/i', $message) === 1) {
            return str_contains($message, 'Write Conflict, txnStartTS is stale');
        }

        if (preg_match('/(?:General error:\s*|ERROR\s+)8002\b/i', $message) !== 1) {
            return false;
        }

        $normalized = strtolower($message);

        return str_contains($normalized, 'select for update')
            && str_contains($normalized, 'commit conflict')
            && (str_contains($normalized, 'cannot be retried') || str_contains($normalized, 'can not retry'));
    }

    private function concurrencyErrors(): ConcurrencyErrorDetectorContract
    {
        $container = Container::getInstance();

        return $container->bound(ConcurrencyErrorDetectorContract::class)
            ? $container->make(ConcurrencyErrorDetectorContract::class)
            : new ConcurrencyErrorDetector;
    }

    private function lostConnections(): LostConnectionDetectorContract
    {
        $container = Container::getInstance();

        return $container->bound(LostConnectionDetectorContract::class)
            ? $container->make(LostConnectionDetectorContract::class)
            : new LostConnectionDetector;
    }
}
