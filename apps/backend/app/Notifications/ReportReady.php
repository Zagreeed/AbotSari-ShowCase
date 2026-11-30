<?php

namespace App\Notifications;

use App\Models\AdminReport;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Tells an administrator a scheduled report is ready. It carries a link to the console only: the
 * PDF stays in the console, so its figures never sit in a mailbox.
 */
class ReportReady extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly AdminReport $report)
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
            ->subject('Report ready: '.$this->report->title)
            ->line('The scheduled report "'.$this->report->title.'" is ready, '.$this->report->pages.' pages.')
            ->action('Open it in the console', config('app.admin_url').'/reports/'.$this->report->id)
            ->line('The PDF stays in the AbotSari console. Read it there before sharing it with anyone outside head office.');
    }
}
