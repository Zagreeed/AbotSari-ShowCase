<?php

namespace App\Actions\Booking;

use App\Enums\BookingCredentialStatus;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\BookingCredential;

final class IssueBookingCredential
{
    /** @return array{credential: BookingCredential, payload: string} */
    public function handle(Booking $booking): array
    {
        $now = now();
        $booking->bookingCredentials()->where('status', BookingCredentialStatus::Active->value)->update([
            'status' => BookingCredentialStatus::Invalidated->value, 'invalidated_at' => $now, 'invalidation_reason' => 'regenerated',
        ]);
        $payload = 'abotsari_booking:v1:'.rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $credential = $booking->bookingCredentials()->create([
            'token_hash' => hash('sha256', $payload), 'encrypted_payload' => $payload,
            'generation' => ((int) $booking->bookingCredentials()->max('generation')) + 1,
            'status' => BookingCredentialStatus::Active, 'generated_at' => $now,
            'expires_at' => $now->copy()->addHours((int) config('booking.booking_qr_ttl_hours')),
        ]);
        AuditLog::create([
            'actor_user_id' => $booking->shopper->user_id,
            'subject_type' => Booking::class,
            'subject_id' => $booking->id,
            'action' => 'booking_qr.issued',
            'outcome' => 'success',
            'metadata' => [
                'credential_id' => $credential->id,
                'generation' => $credential->generation,
                'expires_at' => $credential->expires_at->toIso8601String(),
            ],
            'occurred_at' => $now,
        ]);

        return compact('credential', 'payload');
    }
}
