<?php

namespace App\Services\Operations;

final class SanitizeOperationalData
{
    private const SENSITIVE_KEYS = ['password', 'token', 'secret', 'authorization', 'cookie', 'otp', 'pin', 'path', 'payload', 'exception'];

    public function text(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return $value;
        }

        return 'Operational failure; inspect protected server logs using the record identifier.';
    }

    public function metadata(?array $metadata): ?array
    {
        if ($metadata === null) {
            return null;
        }

        $clean = [];
        foreach ($metadata as $key => $value) {
            $normalized = strtolower((string) $key);
            $clean[$key] = collect(self::SENSITIVE_KEYS)->contains(fn (string $word): bool => str_contains($normalized, $word))
                ? '[redacted]'
                : (is_array($value) ? $this->metadata($value) : $value);
        }

        return $clean;
    }
}
