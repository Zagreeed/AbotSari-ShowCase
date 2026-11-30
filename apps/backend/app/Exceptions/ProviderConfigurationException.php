<?php

namespace App\Exceptions;

use RuntimeException;

final class ProviderConfigurationException extends RuntimeException
{
    /** @param list<array{component: string, variable: string, reason_code: string}> $issues */
    public function __construct(public readonly array $issues)
    {
        parent::__construct(collect($issues)->map(
            fn (array $issue): string => "component={$issue['component']} variable={$issue['variable']} reason_code={$issue['reason_code']}"
        )->implode('; '));
    }
}
