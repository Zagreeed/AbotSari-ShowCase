<?php

namespace App\Actions\Notification;

use App\Models\Notification;
use App\Models\OutboxEvent;
use App\Models\User;

/** Writes an inbox row plus its push outbox event; callers own the surrounding transaction. */
final class CreateNotification
{
    /** @param array<string, mixed> $data */
    public function handle(User $recipient, string $type, string $title, string $message, array $data = [], ?int $bookingId = null): Notification
    {
        $notification = Notification::create([
            'recipient_user_id' => $recipient->id,
            'booking_id' => $bookingId,
            'type' => $type,
            'title' => $title,
            'message' => $message,
            'data' => $data ?: null,
        ]);
        OutboxEvent::create([
            'aggregate_type' => Notification::class,
            'aggregate_id' => $notification->id,
            'event_type' => 'notification.push',
            'deduplication_key' => "notification:{$notification->id}:push",
            'payload' => ['notification_id' => $notification->id],
            'available_at' => now(),
        ]);

        return $notification;
    }
}
