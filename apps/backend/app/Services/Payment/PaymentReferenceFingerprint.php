<?php

namespace App\Services\Payment;

final class PaymentReferenceFingerprint
{
    public function canonicalize(string $reference): string
    {
        return mb_strtolower(preg_replace('/\s+/u', ' ', trim($reference)) ?? '');
    }

    public function fingerprint(string $reference): string
    {
        return hash_hmac('sha256', $this->canonicalize($reference), (string) config('app.key'));
    }
}
