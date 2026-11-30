<?php

namespace App\Notifications\Concerns;

use App\Queue\Middleware\EnsureCredentialMailDelivery;
use DateTimeInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Email;

trait QueuesCredentialMail
{
    use Queueable;

    public int $tries = 4;

    public int $timeout = 20;

    private string $deliveryKey;

    private DateTimeInterface $credentialExpiresAt;

    protected function initializeCredentialMail(DateTimeInterface $expiresAt): void
    {
        $this->deliveryKey = (string) Str::uuid();
        $this->credentialExpiresAt = $expiresAt;
        $this->afterCommit();
        $this->onQueue('mail');
    }

    public function retryUntil(): DateTimeInterface
    {
        return $this->credentialExpiresAt;
    }

    /** @return array<int, int> */
    public function backoff(): array
    {
        return [random_int(4, 6), random_int(9, 12), random_int(18, 24)];
    }

    public function middleware(object $notifiable, string $channel): array
    {
        return [EnsureCredentialMailDelivery::class.':'.$this->deliveryKey.','.$this->credentialExpiresAt->getTimestamp()];
    }

    protected function withDeliveryKey(MailMessage $message): MailMessage
    {
        return $message->withSymfonyMessage(function (Email $email): void {
            $email->getHeaders()->addTextHeader('X-AbotSari-Delivery-Key', $this->deliveryKey);
        });
    }
}
