<?php

namespace App\Data\Account;

final readonly class UpdateProfileData
{
    public function __construct(public string $firstName, public string $lastName, public string $mobileNumber) {}
}
