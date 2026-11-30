<?php

namespace App\Data\Auth;

use App\Enums\UserRole;

final readonly class RegisterData
{
    public function __construct(
        public string $firstName,
        public string $lastName,
        public string $email,
        public string $mobileNumber,
        public string $password,
        public UserRole $role,
        public string $deviceName,
    ) {}
}
