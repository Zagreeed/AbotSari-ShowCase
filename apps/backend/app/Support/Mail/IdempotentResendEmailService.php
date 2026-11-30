<?php

namespace App\Support\Mail;

use Resend\Email;
use Resend\Service\Email as ResendEmailService;

final class IdempotentResendEmailService extends ResendEmailService
{
    public function send(array $parameters, array $options = []): Email
    {
        $deliveryKey = $parameters['headers']['X-AbotSari-Delivery-Key'] ?? null;
        unset($parameters['headers']['X-AbotSari-Delivery-Key']);

        if (is_string($deliveryKey) && $deliveryKey !== '') {
            $options['idempotency_key'] = $deliveryKey;
        }

        return parent::send($parameters, $options);
    }
}
