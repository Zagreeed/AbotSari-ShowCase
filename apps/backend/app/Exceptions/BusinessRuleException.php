<?php

namespace App\Exceptions;

use RuntimeException;

class BusinessRuleException extends RuntimeException
{
    /** @param array<string, mixed> $metadata */
    public function __construct(public readonly string $errorCode, string $message, public readonly int $status = 422, public readonly array $metadata = [])
    {
        parent::__construct($message);
    }

    /** @return array{message: string, errors: array{domain: list<string>}} */
    public function payload(): array
    {
        return [
            'message' => $this->getMessage(),
            'errors' => ['domain' => [$this->errorCode]],
        ];
    }
}
