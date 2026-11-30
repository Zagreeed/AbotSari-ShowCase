<?php

namespace App\Data\Account;

final readonly class RegisterDeviceData
{
    public function __construct(public string $platform, public string $pushToken, public ?string $label) {}
}
