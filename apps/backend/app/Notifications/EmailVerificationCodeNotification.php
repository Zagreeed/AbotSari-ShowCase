<?php

namespace App\Notifications;

use App\Models\EmailVerificationCode;
use App\Models\User;
use App\Notifications\Concerns\QueuesCredentialMail;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Hash;

class EmailVerificationCodeNotification extends Notification implements ShouldBeEncrypted, ShouldQueue
{
    use QueuesCredentialMail;

    public function __construct(private readonly string $code, ?\DateTimeInterface $expiresAt = null)
    {
        $this->initializeCredentialMail($expiresAt ?? now()->addMinutes((int) config('commercial.verification.minutes')));
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return $this->withDeliveryKey((new MailMessage)
            ->subject('Verify your AbotSari email')
            ->line('Your email verification code is: '.$this->code)
            ->line('This code expires in '.config('commercial.verification.minutes').' minutes.'));
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        if (! $notifiable instanceof User || $notifiable->email_verified_at !== null) {
            return false;
        }

        $record = EmailVerificationCode::query()->where('user_id', $notifiable->id)->first();

        return $record !== null && $record->expires_at->isFuture() && Hash::check($this->code, $record->code_hash);
    }
}
