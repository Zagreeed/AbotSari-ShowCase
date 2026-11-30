<?php

namespace App\Data\Auth;

use App\Enums\UserRole;

final readonly class LoginData
{
    public function __construct(public string $email, public string $password, public string $deviceName, public UserRole $role) {}
}
