<?php

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentReferenceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $varianceCents = $this->signedCents((string) ($this->variance_amount ?? '0.00'));

        return [
            'id' => (int) $this->id,
            'booking_id' => $this->booking_id ? (int) $this->booking_id : null,
            'purpose' => $this->purpose->value,
            'payment_method' => $this->payment_method->value,
            'amount' => $this->amount,
            'expected_amount' => $this->expected_amount,
            'submitted_amount' => $this->amount,
            'variance_amount' => $this->variance_amount,
            'variance_classification' => match (true) {
                $varianceCents < 0 => 'underpayment',
                $varianceCents > 0 => 'overpayment',
                default => 'exact',
            },
            'currency' => $this->currency,
            'external_reference' => $this->external_reference,
            'proof_available' => $this->proof_file_id !== null,
            'status' => $this->status->value,
            'rejection_reason' => $this->rejection_reason,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'verified_at' => $this->verified_at?->toIso8601String(),
            'rejected_at' => $this->rejected_at?->toIso8601String(),
            'proposed_allocations' => $this->whenLoaded('allocationIntents', fn () => $this->allocationIntents->map(fn ($intent): array => [
                'payment_obligation_id' => (int) $intent->payment_obligation_id,
                'amount' => $intent->amount,
                'currency' => $intent->currency,
            ])->values()),
            'confirmed_allocations' => $this->whenLoaded('allocations', fn () => $this->allocations->map(fn ($allocation): array => [
                'payment_obligation_id' => (int) $allocation->payment_obligation_id,
                'amount' => $allocation->amount,
                'currency' => $allocation->currency,
                'allocated_at' => $allocation->allocated_at?->toIso8601String(),
            ])->values()),
            'related_adjustments' => $this->whenLoaded('adjustments', fn () => $this->adjustments->map(fn ($adjustment): array => [
                'id' => (int) $adjustment->id,
                'type' => $adjustment->adjustment_type->value,
                'status' => $adjustment->status->value,
                'variance_amount' => $adjustment->variance_amount,
            ])->values()),
        ];
    }

    private function signedCents(string $amount): int
    {
        $negative = str_starts_with($amount, '-');
        $cents = Money::toCents(ltrim($amount, '-'));

        return $negative ? -$cents : $cents;
    }
}
