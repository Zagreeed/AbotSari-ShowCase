<?php

namespace App\Services\Payment;

use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\ConfirmedPaymentReferenceClaim;
use App\Models\PaymentReference;
use Illuminate\Database\QueryException;

final class ClaimConfirmedPaymentReference
{
    public function __construct(private readonly PaymentReferenceFingerprint $fingerprints) {}

    public function handle(PaymentReference $payment): void
    {
        if (! in_array($payment->payment_method, PaymentMethod::digital(), true)
            || trim((string) $payment->external_reference) === ''
            || ! $this->isInbound($payment)) {
            return;
        }

        try {
            ConfirmedPaymentReferenceClaim::query()->create([
                'store_id' => $payment->booking->store_id,
                'payment_reference_id' => $payment->id,
                'provider' => $payment->payment_method,
                'reference_fingerprint' => $this->fingerprints->fingerprint($payment->external_reference),
                'is_backfill' => false,
                'claimed_at' => now(),
            ]);
        } catch (QueryException $exception) {
            if ($this->isUniqueViolation($exception)) {
                throw new BusinessRuleException('PAYMENT_REFERENCE_DUPLICATE', 'This payment reference has already been confirmed for the receiving store and provider.', 409);
            }

            throw $exception;
        }
    }

    private function isInbound(PaymentReference $payment): bool
    {
        return $payment->allocations()->whereHas('obligation', fn ($query) => $query->where('direction', PaymentDirection::Inbound))->exists();
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        return in_array((string) $exception->getCode(), ['23000', '23505'], true)
            || str_contains(strtolower($exception->getMessage()), 'unique constraint');
    }
}
