<?php

namespace App\Actions\Payment;

use App\Actions\Booking\ActivateBookingIfReady;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use App\Models\StoreOwnerProfile;
use App\Services\Files\PrivateImageStorage;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Services\Payment\ReconcilePaymentAdjustments;
use App\Support\Money;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class RecordRefundSettlement
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly ReconcilePaymentAdjustments $adjustments,
        private readonly PrivateImageStorage $images,
        private readonly RecordBookingActivity $activity,
        private readonly ActivateBookingIfReady $activation,
    ) {}

    /** @param array<int, array{payment_obligation_id: int, amount: string}> $requestedAllocations */
    public function handle(StoreOwnerProfile $owner, Booking $booking, PaymentMethod $method, ?string $externalReference, ?UploadedFile $proof, array $requestedAllocations, string $key): PaymentReference
    {
        $proofHash = $proof ? hash_file('sha256', $proof->getRealPath()) : null;
        $payload = [
            'booking_id' => $booking->id,
            'payment_method' => $method->value,
            'external_reference' => $externalReference,
            'proof_sha256' => $proofHash,
            'allocations' => $requestedAllocations,
        ];
        /** @var PaymentReference|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'payment.refund.record', $key, $payload);
        if ($replayed) {
            return $replayed->load(['proofFile', 'allocations.obligation', 'adjustments']);
        }

        $stagedProof = $proof ? StagedPrivateUpload::image($this->images, $proof, 'refund-proofs') : null;

        try {
            /** @var PaymentReference $result */
            $result = $this->idempotency->model($owner->user, 'payment.refund.record', $key, $payload, function () use ($owner, $booking, $method, $externalReference, $proof, $requestedAllocations, $stagedProof): PaymentReference {
                $locked = Booking::query()->with('shopper.user')->lockForUpdate()->findOrFail($booking->id);
                if ($locked->paymentDisputes()->where('status', 'open')->where('affected_transition', 'refund')->lockForUpdate()->exists()) {
                    throw new BusinessRuleException('PAYMENT_DISPUTE_GATE_BLOCKED', 'An open refund dispute must be resolved before settlement.', 409);
                }
                $ids = collect($requestedAllocations)->pluck('payment_obligation_id')->map(fn ($id): int => (int) $id)->sort()->values();
                $obligations = PaymentObligation::query()->whereIn('id', $ids)->lockForUpdate()->get()->keyBy('id');
                PaymentAllocation::query()->whereIn('payment_obligation_id', $ids)->lockForUpdate()->get();
                if ($obligations->count() !== $ids->count()) {
                    throw new BusinessRuleException('REFUND_ALLOCATION_INVALID', 'A refund obligation is unavailable.', 422);
                }

                $total = 0;
                foreach ($requestedAllocations as $line) {
                    $obligation = $obligations->get((int) $line['payment_obligation_id']);
                    if ($obligation->booking_id !== $locked->id || $obligation->direction !== PaymentDirection::Outbound || $obligation->currency !== $locked->currency) {
                        throw new BusinessRuleException('REFUND_ALLOCATION_INVALID', 'Only this booking’s outbound obligations may be settled.', 422);
                    }
                    $amount = Money::toCents((string) $line['amount']);
                    if ($amount > $this->satisfaction->outstandingCents($obligation)) {
                        throw new BusinessRuleException('REFUND_ALLOCATION_EXCESSIVE', 'A refund allocation exceeds the outstanding obligation.', 422);
                    }
                    $total += $amount;
                }

                if ($method !== PaymentMethod::Cash && blank($externalReference) && ! $proof) {
                    throw new BusinessRuleException('REFUND_EVIDENCE_REQUIRED', 'Digital refunds require an external reference or private proof.', 422);
                }
                $file = $stagedProof?->persist($owner->user_id);
                $payment = $locked->paymentReferences()->create([
                    'purpose' => PaymentPurpose::Refund,
                    'submitted_by_user_id' => $owner->user_id,
                    'verified_by_user_id' => $owner->user_id,
                    'payment_method' => $method,
                    'amount' => Money::formatCents($total),
                    'expected_amount' => Money::formatCents($total),
                    'variance_amount' => '0.00',
                    'currency' => $locked->currency,
                    'external_reference' => $externalReference,
                    'proof_file_id' => $file?->id,
                    'status' => PaymentStatus::Confirmed,
                    'submitted_at' => now(),
                    'verified_at' => now(),
                ]);
                foreach ($requestedAllocations as $line) {
                    PaymentAllocation::query()->create([
                        'payment_reference_id' => $payment->id,
                        'payment_obligation_id' => (int) $line['payment_obligation_id'],
                        'amount' => (string) $line['amount'],
                        'currency' => $locked->currency,
                        'source_key' => "v2:refund-settlement:{$payment->id}:{$line['payment_obligation_id']}",
                        'allocated_at' => now(),
                    ]);
                }

                $this->adjustments->handle($locked);
                if ($locked->status === BookingStatus::PaymentRequired) {
                    $this->activation->handle($locked);
                }
                $this->activity->handle($locked, $owner->user, 'payment.refund.recorded', metadata: [
                    'payment_reference_id' => $payment->id,
                    'payment_method' => $method->value,
                    'amount' => Money::formatCents($total),
                    'has_proof' => $file !== null,
                ], notifications: [[
                    'user' => $locked->shopper->user,
                    'title' => 'Refund recorded',
                    'message' => 'The store recorded a refund settlement for your booking.',
                ]]);

                return $payment;
            });

            return $result->load(['proofFile', 'allocations.obligation', 'adjustments']);
        } finally {
            $stagedProof?->cleanupIfUnreferenced();
        }
    }
}
