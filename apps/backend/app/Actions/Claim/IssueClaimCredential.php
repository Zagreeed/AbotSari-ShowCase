<?php

namespace App\Actions\Claim;

use App\Enums\ClaimCredentialStatus;
use App\Models\ClaimCredential;
use App\Models\Parcel;

final class IssueClaimCredential
{
    public function handle(Parcel $parcel, string $reason = 'regenerated'): ClaimCredential
    {
        $now = now();
        $parcel->claimCredentials()->where('status', ClaimCredentialStatus::Active->value)->update([
            'status' => ClaimCredentialStatus::Invalidated->value,
            'invalidated_at' => $now,
            'invalidation_reason' => $reason,
        ]);
        $generation = ((int) $parcel->claimCredentials()->max('generation')) + 1;
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $payload = "abotsari_claim:v1:{$token}";

        return $parcel->claimCredentials()->create([
            'token_hash' => hash('sha256', $payload),
            'encrypted_payload' => $payload,
            'generation' => $generation,
            'status' => ClaimCredentialStatus::Active,
            'generated_at' => $now,
            'expires_at' => $now->copy()->addMinutes((int) config('booking.claim_ttl_minutes')),
        ]);
    }
}
