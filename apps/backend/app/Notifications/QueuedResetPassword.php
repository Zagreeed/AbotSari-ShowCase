<?php

namespace App\Notifications;

use App\Models\User;
use App\Notifications\Concerns\QueuesCredentialMail;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\Password;

final class QueuedResetPassword extends ResetPassword implements ShouldBeEncrypted, ShouldQueue
{
    use QueuesCredentialMail;

    public function __construct(string $token)
    {
        parent::__construct($token);
        $minutes = (int) config('auth.passwords.'.config('auth.defaults.passwords').'.expire');
        $this->initializeCredentialMail(now()->addMinutes($minutes));
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        return $notifiable instanceof User
            && $notifiable->is_active
            && Password::broker()->tokenExists($notifiable, $this->token);
    }

    public function toMail(mixed $notifiable): MailMessage
    {
        return $this->withDeliveryKey(parent::toMail($notifiable));
    }
}
