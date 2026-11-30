<?php

namespace App\Queue\Middleware;

use App\Support\Mail\MailFailureClassifier;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Facades\Cache;
use Throwable;

final class EnsureCredentialMailDelivery
{
    public function __construct(private readonly MailFailureClassifier $classifier) {}

    public function handle(object $job, Closure $next, string $deliveryKey, string $expiresAtTimestamp): void
    {
        $expiresAt = CarbonImmutable::createFromTimestampUTC((int) $expiresAtTimestamp);
        $sentKey = $this->cacheKey($deliveryKey, 'sent');
        if (Cache::has($sentKey) || now()->greaterThanOrEqualTo($expiresAt)) {
            return;
        }

        $lock = Cache::lock($this->cacheKey($deliveryKey, 'processing'), 25);
        if (! $lock->get()) {
            $job->release(random_int(2, 5));

            return;
        }

        try {
            if (Cache::has($sentKey)) {
                return;
            }

            $next($job);
            Cache::put($sentKey, true, $expiresAt);
        } catch (Throwable $exception) {
            $classified = $this->classifier->classify($exception);
            if (! $classified->retryable) {
                $job->fail($classified);

                return;
            }

            throw $classified;
        } finally {
            $lock->release();
        }
    }

    private function cacheKey(string $deliveryKey, string $suffix): string
    {
        return 'credential-mail:'.hash('sha256', $deliveryKey).':'.$suffix;
    }
}
