<?php

namespace App\Exceptions;

use RuntimeException;

final class PrivateFileOperationException extends RuntimeException
{
    public function __construct(
        public readonly string $reasonCode,
        public readonly bool $retryable,
    ) {
        parent::__construct($reasonCode);
    }

    public function isMissing(): bool
    {
        return $this->reasonCode === 'provider_object_missing';
    }
}
