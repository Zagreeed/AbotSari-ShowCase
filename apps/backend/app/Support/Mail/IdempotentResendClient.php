<?php

namespace App\Support\Mail;

use Resend\Contracts\Client;
use Resend\Contracts\Transporter;

final class IdempotentResendClient implements Client
{
    public readonly IdempotentResendEmailService $emails;

    public function __construct(Transporter $transporter)
    {
        $this->emails = new IdempotentResendEmailService($transporter);
    }
}
