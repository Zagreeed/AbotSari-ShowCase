<?php

namespace App\Support\Mail;

use App\Exceptions\MailDeliveryException;
use Resend\Exceptions\ErrorException;
use Resend\Exceptions\TransporterException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Throwable;

final class MailFailureClassifier
{
    public function classify(Throwable $exception): MailDeliveryException
    {
        for ($current = $exception; $current; $current = $current->getPrevious()) {
            if ($current instanceof ErrorException) {
                $status = $current->getErrorCode();

                return match (true) {
                    $status === 429 => new MailDeliveryException('mail_provider_rate_limited', true),
                    $status >= 500 => new MailDeliveryException('mail_provider_unavailable', true),
                    $status >= 400 => new MailDeliveryException('mail_provider_rejected', false),
                    default => new MailDeliveryException('mail_provider_invalid_response', true),
                };
            }

        }

        for ($current = $exception; $current; $current = $current->getPrevious()) {
            if ($current instanceof TransporterException || $current instanceof TransportExceptionInterface) {
                return new MailDeliveryException('mail_provider_network_failure', true);
            }
        }

        return new MailDeliveryException('mail_delivery_failed', false);
    }
}
