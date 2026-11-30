<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Tells a shopper that head office changed their profile, so a change they didn't ask for gets noticed. */
class ProfileChangedByAdmin extends Notification implements ShouldQueue
{
    use Queueable;

    /** @param  list<string>  $fields  readable names of what changed */
    public function __construct(public readonly array $fields)
    {
        $this->afterCommit();
        $this->onQueue('mail');
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your AbotSari profile was updated')
            ->line('AbotSari support updated your profile: '.implode(', ', $this->fields).'.')
            ->line('If you did not ask for this change, reply to this email or contact AbotSari support.');
    }
}
