<?php

namespace App\Services\Push;

use App\Models\Device;
use App\Models\Notification;
use App\Support\FcmPayload;

final class FcmPayloadBuilder
{
    private const MAX_BYTES = 4096;

    public function build(Device $device, Notification $notification): FcmPayload
    {
        [$title, $body, $fallbackUsed] = $this->safeCopy($notification);
        $message = [
            'token' => $device->push_token,
            'notification' => ['title' => $title, 'body' => $body],
            // booking_id is an opaque routing hint; the tapped screen re-fetches through its policy.
            'data' => array_filter([
                'notification_id' => (string) $notification->id,
                'type' => (string) $notification->type,
                'booking_id' => $notification->booking_id ? (string) $notification->booking_id : null,
            ], fn (?string $value): bool => $value !== null),
            // Must match the channel the mobile app creates (apps/mobile src/features/notifications/push.ts).
            'android' => ['priority' => 'HIGH', 'notification' => ['channel_id' => 'default']],
        ];

        $encoded = json_encode(['message' => $message], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (! is_string($encoded) || strlen($encoded) > self::MAX_BYTES) {
            return new FcmPayload(null, 'payload_too_large', $fallbackUsed);
        }

        return new FcmPayload(['message' => $message], null, $fallbackUsed);
    }

    /** @return array{string, string, bool} */
    private function safeCopy(Notification $notification): array
    {
        $title = (string) $notification->title;
        $body = (string) $notification->message;
        if ($this->isSafe($title) && $this->isSafe($body)) {
            return [$title, $body, false];
        }

        return match (true) {
            str_starts_with((string) $notification->type, 'booking.') => ['Booking update', 'Open AbotSari to view the latest booking update.', true],
            str_starts_with((string) $notification->type, 'parcel.') => ['Parcel update', 'Open AbotSari to view the latest parcel update.', true],
            str_starts_with((string) $notification->type, 'payment.') => ['Payment update', 'Open AbotSari to view the latest payment update.', true],
            default => ['AbotSari update', 'Open AbotSari to view your latest update.', true],
        };
    }

    private function isSafe(string $value): bool
    {
        if ($value === '' || preg_match('//u', $value) !== 1 || strlen($value) > 1500) {
            return false;
        }

        if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $value) === 1
            || preg_match('~https?://|www\.~iu', $value) === 1) {
            return false;
        }

        return preg_match('/(?:bearer\s+[A-Za-z0-9._~-]+|-----BEGIN [A-Z ]+PRIVATE KEY-----|(?:api[_ -]?key|password|secret|token)\s*[:=]\s*\S+)/iu', $value) !== 1;
    }
}
