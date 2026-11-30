<?php

namespace App\Actions\DeferredCod;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\DeferredCodStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentReference;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Services\Payment\DeferredCodReimbursement;
use App\Services\Payment\PaymentObligationSatisfaction;
use App\Support\Money;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class SubmitReimbursementReference
{
    public function __construct(
        private RunIdempotently $idempotency,
        private RecordBookingActivity $activity,
        private PrivateImageStorage $images,
        private DeferredCodReimbursement $reimbursement,
        private PaymentObligationSatisfaction $satisfaction,
    ) {}

    public function handle(User $shopper, Booking $booking, Parcel $parcel, PaymentMethod $method, string $externalReference, ?UploadedFile $proof, string $key): PaymentReference
    {
        $checksum = $proof ? hash_file('sha256', $proof->getRealPath()) : null;
        $payload = [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'payment_method' => $method->value, 'external_reference' => $externalReference, 'proof_sha256' => $checksum,
        ];
        /** @var PaymentReference|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($shopper, 'deferred_cod.reimbursement_reference', $key, $payload);
        if ($replayed) {
            return $replayed->load(['allocationIntents', 'allocations']);
        }

        $stagedProof = $proof ? StagedPrivateUpload::image($this->images, $proof, 'reimbursement-proofs') : null;
        try {
            /** @var PaymentReference $result */
            $result = $this->idempotency->model($shopper, 'deferred_cod.reimbursement_reference', $key, $payload, function () use ($shopper, $booking, $parcel, $method, $externalReference, $stagedProof): PaymentReference {
                $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
                $deferred = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
                if (! $deferred || ! in_array($deferred->status, [DeferredCodStatus::PaidByStore, DeferredCodStatus::Defaulted], true)) {
                    throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'A reimbursement reference is not expected in the current state.', 409);
                }
                $obligations = $this->reimbursement->bind($locked, $lockedParcel, $deferred, $method);
                $total = (string) $deferred->digital_reimbursement_total;
                $fileId = null;
                if ($stagedProof) {
                    $fileId = $stagedProof->persist($shopper->id)->id;
                }
                $reference = PaymentReference::create([
                    'booking_id' => $locked->id,
                    'deferred_cod_record_id' => $deferred->id,
                    'purpose' => PaymentPurpose::DeferredCodReimbursement,
                    'submitted_by_user_id' => $shopper->id,
                    'payment_method' => $method,
                    'amount' => $total,
                    'expected_amount' => $total,
                    'variance_amount' => '0.00',
                    'currency' => $deferred->currency,
                    'external_reference' => $externalReference,
                    'proof_file_id' => $fileId,
                    'status' => PaymentStatus::Submitted,
                    'submitted_at' => now(),
                ]);
                foreach ($obligations as $obligation) {
                    $reference->allocationIntents()->create([
                        'payment_obligation_id' => $obligation->id,
                        'amount' => Money::formatCents($this->satisfaction->outstandingCents($obligation)),
                        'currency' => $deferred->currency,
                    ]);
                }
                $this->activity->handle($locked, $shopper, 'deferred_cod.reimbursement_submitted', 'paid_by_store', 'paid_by_store', ['parcel_id' => $lockedParcel->id], [
                    ['user' => $locked->store->owner->user, 'title' => 'Reimbursement submitted', 'message' => 'A shopper submitted a reimbursement reference.'],
                ]);

                return $reference;
            });

            return $result->load(['allocationIntents', 'allocations']);
        } finally {
            $stagedProof?->cleanupIfUnreferenced();
        }
    }
}
