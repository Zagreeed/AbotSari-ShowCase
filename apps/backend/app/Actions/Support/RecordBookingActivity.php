<?php

namespace App\Actions\Support;

use App\Actions\Notification\CreateNotification;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\User;
use Illuminate\Support\Str;

final class RecordBookingActivity
{
    public function __construct(private readonly CreateNotification $notifications) {}

    /**
     * @param  array<string, mixed>  $metadata
     * @param  list<array{user: User, type?: string, title?: string, message?: string}>  $notifications
     */
    public function handle(
        Booking $booking,
        ?User $actor,
        string $eventType,
        ?string $fromState = null,
        ?string $toState = null,
        array $metadata = [],
        array $notifications = [],
    ): void {
        $booking->events()->create([
            'actor_user_id' => $actor?->id,
            'event_type' => $eventType,
            'from_state' => $fromState,
            'to_state' => $toState,
            'metadata' => $metadata ?: null,
            'occurred_at' => now(),
        ]);

        AuditLog::create([
            'actor_user_id' => $actor?->id,
            'subject_type' => Booking::class,
            'subject_id' => $booking->id,
            'action' => $eventType,
            'outcome' => 'success',
            'metadata' => $metadata ?: null,
            'occurred_at' => now(),
        ]);

        foreach ($notifications as $definition) {
            $this->notifications->handle(
                $definition['user'],
                $definition['type'] ?? $eventType,
                $definition['title'] ?? Str::headline($eventType),
                $definition['message'] ?? 'Your booking has been updated.',
                [...$metadata, 'booking_id' => $booking->id, 'event' => $eventType, 'status' => $toState],
                $booking->id,
            );
        }
    }
}
