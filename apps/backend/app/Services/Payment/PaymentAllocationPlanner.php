<?php

namespace App\Services\Payment;

use App\Enums\BookingStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\PaymentObligation;
use App\Support\Money;
use Illuminate\Support\Collection;

final class PaymentAllocationPlanner
{
    public function __construct(private readonly PaymentObligationSatisfaction $satisfaction) {}

    /**
     * @param  array<int, array{payment_obligation_id: int, amount: string}>|null  $requestedAllocations
     * @return array{expected_cents: int, submitted_cents: int, variance_cents: int, allocations: array<int, array{payment_obligation_id: int, amount_cents: int}>}
     */
    public function plan(Booking $booking, PaymentMethod $method, ?string $submittedAmount, ?array $requestedAllocations): array
    {
        $stage = $booking->status === BookingStatus::PaymentRequired ? PaymentDueStage::Activation : PaymentDueStage::AdjustmentResolution;
        $obligations = $booking->paymentObligations()
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', $stage)
            ->where('payment_method', $method)
            ->orderBy('id')
            ->get();
        $obligations->load('allocations');
        $expected = $obligations->sum(fn (PaymentObligation $obligation): int => $this->satisfaction->outstandingCents($obligation));
        if ($expected <= 0) {
            throw new BusinessRuleException('PAYMENT_ALREADY_CONFIRMED', 'This provider has no outstanding activation obligations.', 409);
        }

        $submitted = $submittedAmount === null ? $expected : Money::toCents($submittedAmount);
        if ($submitted <= 0) {
            throw new BusinessRuleException('PAYMENT_AMOUNT_INVALID', 'The submitted amount must be greater than zero.', 422);
        }
        if ($submitted !== $expected && $requestedAllocations === null) {
            throw new BusinessRuleException('PAYMENT_ALLOCATIONS_REQUIRED', 'A non-exact payment requires explicit allocation lines.', 422);
        }

        $lines = $requestedAllocations === null
            ? $this->allocateExactly($obligations)
            : $this->validateRequested($booking, $method, $obligations, $requestedAllocations);
        $allocated = array_sum(array_column($lines, 'amount_cents'));
        $requiredAllocation = min($submitted, $expected);
        if ($allocated !== $requiredAllocation) {
            throw new BusinessRuleException('PAYMENT_ALLOCATION_TOTAL_INVALID', 'Allocation lines must equal the submitted amount, or the full outstanding amount for an overpayment.', 422);
        }

        return [
            'expected_cents' => $expected,
            'submitted_cents' => $submitted,
            'variance_cents' => $submitted - $expected,
            'allocations' => $lines,
        ];
    }

    /** @return array<int, array{payment_obligation_id: int, amount_cents: int}> */
    private function allocateExactly(Collection $obligations): array
    {
        return $obligations
            ->map(fn (PaymentObligation $obligation): array => [
                'payment_obligation_id' => $obligation->id,
                'amount_cents' => $this->satisfaction->outstandingCents($obligation),
            ])
            ->filter(fn (array $line): bool => $line['amount_cents'] > 0)
            ->values()
            ->all();
    }

    /**
     * @param  array<int, array{payment_obligation_id: int, amount: string}>  $requested
     * @return array<int, array{payment_obligation_id: int, amount_cents: int}>
     */
    private function validateRequested(Booking $booking, PaymentMethod $method, Collection $compatible, array $requested): array
    {
        $ids = array_column($requested, 'payment_obligation_id');
        if (count($ids) !== count(array_unique($ids))) {
            throw new BusinessRuleException('PAYMENT_ALLOCATION_DUPLICATE', 'An obligation may appear only once in an allocation plan.', 422);
        }

        $compatibleById = $compatible->keyBy('id');
        $lines = [];
        foreach ($requested as $line) {
            $obligation = $compatibleById->get((int) $line['payment_obligation_id']);
            if (! $obligation) {
                $exists = PaymentObligation::query()->find((int) $line['payment_obligation_id']);
                $code = $exists && $exists->booking_id !== $booking->id ? 'PAYMENT_ALLOCATION_BOOKING_INVALID' : 'PAYMENT_ALLOCATION_INCOMPATIBLE';
                throw new BusinessRuleException($code, 'An allocation line is not compatible with this booking payment.', 422);
            }
            if ($obligation->currency !== $booking->currency || $obligation->payment_method !== $method) {
                throw new BusinessRuleException('PAYMENT_ALLOCATION_INCOMPATIBLE', 'An allocation line has an incompatible currency or provider.', 422);
            }
            $amount = Money::toCents((string) $line['amount']);
            if ($amount <= 0 || $amount > $this->satisfaction->outstandingCents($obligation)) {
                throw new BusinessRuleException('PAYMENT_ALLOCATION_EXCESSIVE', 'An allocation exceeds the obligation outstanding amount.', 422);
            }
            $lines[] = ['payment_obligation_id' => $obligation->id, 'amount_cents' => $amount];
        }

        return $lines;
    }
}
