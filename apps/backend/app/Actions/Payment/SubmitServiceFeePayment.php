<?php

namespace App\Actions\Payment;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\ConfirmedPaymentReferenceClaim;
use App\Models\PaymentReference;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Services\Payment\PaymentAllocationPlanner;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Services\Payment\PaymentReferenceFingerprint;
use App\Support\Money;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class SubmitServiceFeePayment
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly RecordBookingActivity $activity,
        private readonly PrivateImageStorage $images,
        private readonly PaymentObligationSatisfaction $satisfaction,
        private readonly PaymentAllocationPlanner $planner,
        private readonly PaymentReferenceFingerprint $fingerprints,
    ) {}

    /** @param array<int, array{payment_obligation_id: int, amount: string}>|null $requestedAllocations */
    public function handle(User $actor, Booking $booking, ?string $requestedMethod, ?string $reference, ?UploadedFile $proof, ?string $submittedAmount, ?array $requestedAllocations, string $key): PaymentReference
    {
        $proofHash = $proof ? hash_file('sha256', $proof->getRealPath()) : null;
        $payload = [
            'booking_id' => $booking->id,
            'payment_method' => $requestedMethod,
            'external_reference' => $reference,
            'proof_sha256' => $proofHash,
            'submitted_amount' => $submittedAmount,
            'allocations' => $requestedAllocations,
        ];
        /** @var PaymentReference|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($actor, 'payment.booking.submit', $key, $payload);
        if ($replayed) {
            return $replayed->load(['proofFile', 'allocationIntents.obligation']);
        }

        $stagedProof = $proof ? StagedPrivateUpload::image($this->images, $proof, 'booking-payment-proofs') : null;

        try {
            /** @var PaymentReference $payment */
            $payment = $this->idempotency->model($actor, 'payment.booking.submit', $key, $payload, function () use ($actor, $booking, $requestedMethod, $reference, $stagedProof, $submittedAmount, $requestedAllocations): PaymentReference {
                $locked = Booking::query()->with('store.owner.user')->lockForUpdate()->findOrFail($booking->id);
                $this->ensureSubmissionWindow($locked);
                $obligations = $this->satisfaction->payableObligations($locked, true);
                $method = $this->resolveMethod($obligations, $requestedMethod);
                $this->ensureReferenceUnused($locked, $method, $reference);
                $purpose = $locked->status === BookingStatus::Active ? PaymentPurpose::Adjustment : PaymentPurpose::BookingPayment;
                if ($locked->paymentReferences()->where('purpose', $purpose)->where('payment_method', $method)->where('status', PaymentStatus::Submitted)->lockForUpdate()->exists()) {
                    throw new BusinessRuleException('PAYMENT_SUBMISSION_PENDING', 'A payment submission for this provider is already awaiting review.', 409);
                }

                $plan = $this->planner->plan($locked, $method, $submittedAmount, $requestedAllocations);
                $file = $stagedProof?->persist($actor->id);
                $payment = $locked->paymentReferences()->create([
                    'purpose' => $purpose,
                    'submitted_by_user_id' => $actor->id,
                    'payment_method' => $method,
                    'amount' => Money::formatCents($plan['submitted_cents']),
                    'expected_amount' => Money::formatCents($plan['expected_cents']),
                    'variance_amount' => Money::formatSignedCents($plan['variance_cents']),
                    'currency' => $locked->currency,
                    'external_reference' => $reference,
                    'proof_file_id' => $file?->id,
                    'status' => PaymentStatus::Submitted,
                    'submitted_at' => now(),
                ]);
                foreach ($plan['allocations'] as $line) {
                    $payment->allocationIntents()->create([
                        'payment_obligation_id' => $line['payment_obligation_id'],
                        'amount' => Money::formatCents($line['amount_cents']),
                        'currency' => $locked->currency,
                    ]);
                }
                if ($locked->status === BookingStatus::PaymentRequired) {
                    // The deadline pauses only once every provider still owed has a receipt in
                    // review. A GCash receipt alone leaves a Maya balance's clock running.
                    $pausing = $this->satisfaction->reviewPausingReference($locked, $obligations);
                    $locked->update([
                        'payment_status' => $locked->payment_method === $method ? PaymentStatus::Submitted : $locked->payment_status,
                        'payment_review_paused_at' => $pausing ? ($locked->payment_review_paused_at ?? now()) : null,
                        'payment_review_reference_id' => $pausing?->id,
                    ]);
                }
                $this->activity->handle($locked, $actor, 'payment.reference.submitted', metadata: [
                    'payment_reference_id' => $payment->id,
                    'payment_method' => $method->value,
                    'has_proof' => $file !== null,
                ], notifications: [[
                    'user' => $locked->store->owner->user,
                    'title' => 'Payment needs review',
                    'message' => 'A shopper submitted a booking payment reference.',
                ]]);

                return $payment;
            });

            return $payment->load(['proofFile', 'allocationIntents.obligation']);
        } finally {
            $stagedProof?->cleanupIfUnreferenced();
        }
    }

    /**
     * The same rule ClaimConfirmedPaymentReference enforces at confirmation, asked at submission:
     * a reference this store already confirmed for this provider cannot pay for anything else, so
     * the shopper hears it now instead of the owner meeting a refusal they cannot resolve.
     */
    private function ensureReferenceUnused(Booking $booking, PaymentMethod $method, ?string $reference): void
    {
        if ($reference === null || trim($reference) === '') {
            return;
        }
        $used = ConfirmedPaymentReferenceClaim::query()
            ->where('store_id', $booking->store_id)
            ->where('provider', $method)
            ->where('reference_fingerprint', $this->fingerprints->fingerprint($reference))
            ->exists();
        if ($used) {
            throw new BusinessRuleException('PAYMENT_REFERENCE_DUPLICATE', 'This reference number was already used for a payment to this store. Enter the reference number printed on your '.$method->label().' receipt.', 409);
        }
    }

    private function ensureSubmissionWindow(Booking $booking): void
    {
        if ($booking->status === BookingStatus::Active
            && $booking->paymentAdjustments()->where('status', 'shopper_approved')->exists()) {
            return;
        }
        if ($booking->status !== BookingStatus::PaymentRequired) {
            throw new BusinessRuleException('PAYMENT_NOT_AVAILABLE', 'Payment submission is unavailable in the current booking state.', 409);
        }
        $withinOriginal = $booking->payment_due_at?->isFuture() === true;
        $withinCorrection = $booking->payment_correction_due_at?->isFuture() === true;
        if (! $withinOriginal && ! $withinCorrection) {
            throw new BusinessRuleException('PAYMENT_DEADLINE_EXPIRED', 'The payment submission deadline has expired.', 409);
        }
    }

    private function resolveMethod($obligations, ?string $requestedMethod): PaymentMethod
    {
        $methods = $this->satisfaction->outstandingDigitalMethods($obligations);
        if ($requestedMethod !== null) {
            $method = PaymentMethod::from($requestedMethod);
            if (! in_array($method, $methods, true)) {
                throw new BusinessRuleException('PAYMENT_METHOD_INVALID', 'The selected provider has no compatible outstanding obligations.', 409);
            }

            return $method;
        }
        if (count($methods) !== 1) {
            throw new BusinessRuleException('PAYMENT_METHOD_REQUIRED', 'Select a payment provider when multiple digital providers are outstanding.', 422);
        }

        return $methods[0];
    }
}
