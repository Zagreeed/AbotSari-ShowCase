<?php

namespace App\Notifications;

use App\Models\AdministratorLoginChallenge;
use App\Models\User;
use App\Notifications\Concerns\QueuesCredentialMail;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AdminLoginOtp extends Notification implements ShouldBeEncrypted, ShouldQueue
{
    use QueuesCredentialMail;

    public function __construct(public readonly string $code, public readonly string $expiresAt, public readonly string $challengeId)
    {
        $this->initializeCredentialMail(now()->parse($expiresAt));
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return $this->withDeliveryKey((new MailMessage)
            ->subject('Your AbotSari administrator login code')
            ->line('Use this single-use code to finish signing in:')
            ->line($this->code)
            ->line("This code expires at {$this->expiresAt}.")
            ->line('If you did not request this code, you can ignore this email.'));
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        return $notifiable instanceof User
            && AdministratorLoginChallenge::query()
                ->whereKey($this->challengeId)
                ->where('user_id', $notifiable->id)
                ->whereNull('consumed_at')
                ->where('expires_at', '>', now())
                ->exists();
    }
}
