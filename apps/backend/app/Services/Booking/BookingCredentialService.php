<?php

namespace App\Services\Booking;

use App\Enums\BookingCredentialStatus;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\BookingCredential;
use App\Models\StoreOwnerProfile;
use App\Models\User;

final class BookingCredentialService
{
    public function preview(StoreOwnerProfile $owner, string $payload, ?string $ipAddress = null, ?string $userAgent = null): ?Booking
    {
        $credential = BookingCredential::query()
            ->with(['booking.store'])
            ->where('token_hash', hash('sha256', $payload))
            ->first();

        $booking = $credential?->booking;
        $valid = $credential !== null
            && $credential->status === BookingCredentialStatus::Active
            && $credential->expires_at->isFuture()
            && $booking?->booking_type === BookingType::WalkIn
            && $booking->status === BookingStatus::Pending
            && $booking->store?->store_owner_profile_id === $owner->id;

        $this->audit($owner, $valid ? $booking : null, $valid ? 'valid' : 'invalid', $ipAddress, $userAgent);

        return $valid ? $booking : null;
    }

    public function consumeForDecision(Booking $booking, ?string $payload, ?User $actor = null): void
    {
        if ($booking->booking_type !== BookingType::WalkIn) {
            if ($payload !== null) {
                throw new BusinessRuleException('BOOKING_QR_PROHIBITED', 'Only Walk-In decisions use a booking credential.', 422);
            }

            return;
        }

        $credential = $payload === null ? null : $booking->bookingCredentials()
            ->where('token_hash', hash('sha256', $payload))
            ->lockForUpdate()
            ->first();

        if ($credential === null
            || $credential->status !== BookingCredentialStatus::Active
            || $credential->expires_at->isPast()) {
            throw new BusinessRuleException('BOOKING_QR_INVALID', 'The booking credential is invalid.', 422);
        }

        $credential->update([
            'status' => BookingCredentialStatus::Used,
            'used_at' => now(),
        ]);
        $this->auditCredential($booking, $actor, 'booking_qr.consumed', 'success', [
            'credential_id' => $credential->id,
            'generation' => $credential->generation,
        ]);
    }

    public function invalidate(Booking $booking, string $reason, ?User $actor = null): void
    {
        $credentials = $booking->bookingCredentials()
            ->where('status', BookingCredentialStatus::Active)
            ->lockForUpdate()
            ->get();
        foreach ($credentials as $credential) {
            $credential->update([
                'status' => BookingCredentialStatus::Invalidated,
                'invalidated_at' => now(),
                'invalidation_reason' => $reason,
            ]);
            $this->auditCredential($booking, $actor, 'booking_qr.invalidated', 'success', [
                'credential_id' => $credential->id,
                'generation' => $credential->generation,
                'reason' => $reason,
            ]);
        }
    }

    private function audit(StoreOwnerProfile $owner, ?Booking $booking, string $result, ?string $ipAddress, ?string $userAgent): void
    {
        AuditLog::create([
            'actor_user_id' => $owner->user_id,
            'subject_type' => $booking ? Booking::class : null,
            'subject_id' => $booking?->id,
            'action' => 'booking_qr.scanned',
            'outcome' => $result === 'valid' ? 'success' : 'failure',
            'metadata' => ['result' => $result],
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent ? mb_substr($userAgent, 0, 1000) : null,
            'occurred_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $metadata */
    private function auditCredential(Booking $booking, ?User $actor, string $action, string $outcome, array $metadata): void
    {
        AuditLog::create([
            'actor_user_id' => $actor?->id,
            'subject_type' => Booking::class,
            'subject_id' => $booking->id,
            'action' => $action,
            'outcome' => $outcome,
            'metadata' => $metadata,
            'occurred_at' => now(),
        ]);
    }
}
