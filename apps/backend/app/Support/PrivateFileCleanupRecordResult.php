<?php

namespace App\Support;

use App\Models\OutboxEvent;

final readonly class PrivateFileCleanupRecordResult
{
    public function __construct(
        public OutboxEvent $event,
        public string $disposition,
    ) {}
}
