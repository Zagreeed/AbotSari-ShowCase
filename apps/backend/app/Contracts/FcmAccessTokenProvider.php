<?php

namespace App\Contracts;

use App\Exceptions\FcmAuthenticationException;

interface FcmAccessTokenProvider
{
    /** @throws FcmAuthenticationException */
    public function accessToken(): string;
}
