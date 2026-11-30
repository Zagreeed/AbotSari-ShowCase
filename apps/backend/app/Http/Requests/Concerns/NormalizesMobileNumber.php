<?php

namespace App\Http\Requests\Concerns;

trait NormalizesMobileNumber
{
    protected function normalizedMobileNumber(mixed $value): string
    {
        $mobileNumber = preg_replace('/\s+/', '', (string) $value);

        return str_starts_with($mobileNumber, '09')
            ? '+63'.substr($mobileNumber, 1)
            : $mobileNumber;
    }
}
