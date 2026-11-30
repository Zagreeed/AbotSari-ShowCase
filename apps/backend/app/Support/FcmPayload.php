<?php

namespace App\Support;

final readonly class FcmPayload
{
    /** @param array<string, mixed>|null $body */
    public function __construct(public ?array $body, public ?string $reasonCode = null, public bool $fallbackUsed = false) {}
}
