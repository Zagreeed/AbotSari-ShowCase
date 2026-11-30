<?php

namespace App\Actions\Payment;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\AdjustmentStatus;
use App\Enums\DisputeStatus;
use App\Enums\PaymentTransition;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\CourierSettlement;
use App\Models\PaymentDispute;
use App\Models\PaymentDisputeEvidence;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class OpenPaymentDispute
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly PrivateImageStorage $images,
        private readonly RecordBookingActivity $activity,
    ) {}

    /** @param array{parcel_id?: int|null, payment_obligation_id?: int|null, payment_adjustment_id?: int|null} $links */
    public function handle(User $actor, Booking $booking, PaymentTransition $transition, string $summary, array $links, ?UploadedFile $evidence, string $key): PaymentDispute
    {
        $evidenceHash = $evidence ? hash_file('sha256', $evidence->getRealPath()) : null;
        $participantUserIds = [$booking->shopper->user_id, $booking->store->owner->user_id];
        $payload = [
            'booking_id' => $booking->id, 'transition' => $transition->value, 'summary' => $summary,
            'links' => $links, 'evidence_sha256' => $evidenceHash,
        ];
        /** @var PaymentDispute|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($actor, 'payment.dispute.open', $key, $payload, $participantUserIds);
        if ($replayed) {
            return $replayed->load('evidence');
        }

        $stagedEvidence = $evidence ? StagedPrivateUpload::image($this->images, $evidence, 'payment-dispute-evidence') : null;
        try {
            /** @var PaymentDispute $result */
            $result = $this->idempotency->model($actor, 'payment.dispute.open', $key, $payload, function () use ($actor, $booking, $transition, $summary, $links, $stagedEvidence): PaymentDispute {
                $locked = Booking::query()->with(['shopper.user', 'store.owner.user'])->lockForUpdate()->findOrFail($booking->id);
                $this->assertLinks($locked, $links);
                $adjustment = isset($links['payment_adjustment_id'])
                    ? $locked->paymentAdjustments()->lockForUpdate()->findOrFail($links['payment_adjustment_id'])
                    : null;
                $parcelId = $links['parcel_id'] ?? $adjustment?->parcel_id;
                $settlementId = $parcelId ? $locked->parcels()->whereKey($parcelId)->value('id') : null;
                $settlementId = $settlementId ? CourierSettlement::query()->where('parcel_id', $settlementId)->value('id') : null;
                if (! $settlementId && isset($links['payment_obligation_id'])) {
                    $settlementId = $locked->paymentObligations()->whereKey($links['payment_obligation_id'])->value('courier_settlement_id');
                }
                $file = $stagedEvidence?->persist($actor->id);
                $dispute = $locked->paymentDisputes()->create([
                    'parcel_id' => $parcelId,
                    'payment_obligation_id' => $links['payment_obligation_id'] ?? null,
                    'payment_adjustment_id' => $adjustment?->id,
                    'courier_settlement_id' => $settlementId,
                    'opened_by_user_id' => $actor->id,
                    'status' => DisputeStatus::Open,
                    'affected_transition' => $transition,
                    'summary' => $summary,
                    'opened_at' => now(),
                ]);
                if ($file) {
                    PaymentDisputeEvidence::query()->create([
                        'payment_dispute_id' => $dispute->id,
                        'submitted_by_user_id' => $actor->id,
                        'private_file_id' => $file->id,
                        'submitted_at' => now(),
                    ]);
                }
                if ($adjustment && ! in_array($adjustment->status, [AdjustmentStatus::Resolved, AdjustmentStatus::Cancelled], true)) {
                    $adjustment->update(['status' => AdjustmentStatus::Disputed]);
                }
                $recipient = $actor->id === $locked->shopper->user_id ? $locked->store->owner->user : $locked->shopper->user;
                $this->activity->handle($locked, $actor, 'payment.dispute.opened', metadata: [
                    'payment_dispute_id' => $dispute->id, 'affected_transition' => $transition->value, 'has_evidence' => $file !== null,
                ], notifications: [[
                    'user' => $recipient, 'title' => 'Payment dispute opened', 'message' => 'A participant opened a payment dispute for this booking.',
                ]]);

                return $dispute;
            }, $participantUserIds);

            return $result->load('evidence');
        } finally {
            $stagedEvidence?->cleanupIfUnreferenced();
        }
    }

    /** @param array{parcel_id?: int|null, payment_obligation_id?: int|null, payment_adjustment_id?: int|null} $links */
    private function assertLinks(Booking $booking, array $links): void
    {
        $checks = [
            'parcel_id' => 'parcels',
            'payment_obligation_id' => 'paymentObligations',
            'payment_adjustment_id' => 'paymentAdjustments',
        ];
        foreach ($checks as $field => $relation) {
            if (isset($links[$field]) && ! $booking->{$relation}()->whereKey($links[$field])->exists()) {
                throw new BusinessRuleException('PAYMENT_DISPUTE_TARGET_INVALID', 'A dispute target does not belong to this booking.', 422);
            }
        }
    }
}
