<?php

namespace App\Exceptions;

use RuntimeException;

final class FcmAuthenticationException extends RuntimeException
{
    public function __construct(public readonly string $reasonCode, public readonly bool $retryable)
    {
        parent::__construct($reasonCode);
    }
}
