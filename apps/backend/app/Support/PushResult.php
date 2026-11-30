<?php

namespace App\Support;

use App\Enums\PushOutcome;

final readonly class PushResult
{
    private function __construct(
        public PushOutcome $outcome,
        public ?string $reasonCode = null,
        public ?int $retryAfterSeconds = null,
        public ?int $httpStatusClass = null,
        public ?int $latencyMilliseconds = null,
    ) {}

    public static function sent(): self
    {
        return new self(PushOutcome::Sent);
    }

    public static function sentWithTelemetry(int $httpStatusClass, int $latencyMilliseconds): self
    {
        return new self(PushOutcome::Sent, null, null, $httpStatusClass, $latencyMilliseconds);
    }

    public static function suppressed(): self
    {
        return new self(PushOutcome::Suppressed, 'push_disabled');
    }

    public static function invalidDevice(string $reasonCode, ?int $httpStatusClass = null, ?int $latencyMilliseconds = null): self
    {
        return new self(PushOutcome::InvalidDevice, $reasonCode, null, $httpStatusClass, $latencyMilliseconds);
    }

    public static function retryable(string $reasonCode, ?int $retryAfterSeconds = null, ?int $httpStatusClass = null, ?int $latencyMilliseconds = null): self
    {
        return new self(PushOutcome::Retryable, $reasonCode, $retryAfterSeconds, $httpStatusClass, $latencyMilliseconds);
    }

    public static function terminal(string $reasonCode, ?int $httpStatusClass = null, ?int $latencyMilliseconds = null): self
    {
        return new self(PushOutcome::Terminal, $reasonCode, null, $httpStatusClass, $latencyMilliseconds);
    }

    public static function deferred(int $retryAfterSeconds): self
    {
        return new self(PushOutcome::Deferred, 'local_rate_limited', $retryAfterSeconds);
    }

    /** @deprecated Use retryable(). */
    public static function transient(string $error): self
    {
        return self::retryable($error);
    }

    /** @deprecated Use invalidDevice() or terminal(). */
    public static function permanent(string $error): self
    {
        return self::invalidDevice($error);
    }
}
