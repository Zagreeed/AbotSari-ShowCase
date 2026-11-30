<?php

namespace App\Actions\Payment;

use App\Actions\Notification\CreateNotification;
use App\Actions\Support\RunIdempotently;
use App\Enums\DisputeStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\PaymentDispute;
use App\Models\PaymentDisputeEvidence;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class AppendPaymentDisputeEvidence
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly PrivateImageStorage $images, private readonly CreateNotification $notifications) {}

    public function handle(User $actor, PaymentDispute $dispute, UploadedFile $evidence, string $key): PaymentDisputeEvidence
    {
        $hash = hash_file('sha256', $evidence->getRealPath());
        $payload = ['payment_dispute_id' => $dispute->id, 'evidence_sha256' => $hash];
        /** @var PaymentDisputeEvidence|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($actor, 'payment.dispute.evidence.append', $key, $payload);
        if ($replayed) {
            return $replayed;
        }

        $stagedEvidence = StagedPrivateUpload::image($this->images, $evidence, 'payment-dispute-evidence');
        try {
            /** @var PaymentDisputeEvidence $result */
            $result = $this->idempotency->model($actor, 'payment.dispute.evidence.append', $key, $payload, function () use ($actor, $dispute, $stagedEvidence): PaymentDisputeEvidence {
                $locked = PaymentDispute::query()->lockForUpdate()->findOrFail($dispute->id);
                if ($locked->status !== DisputeStatus::Open) {
                    throw new BusinessRuleException('PAYMENT_DISPUTE_RESOLVED', 'Evidence cannot be added after dispute resolution.', 409);
                }
                $file = $stagedEvidence->persist($actor->id);
                $evidence = PaymentDisputeEvidence::query()->create([
                    'payment_dispute_id' => $locked->id, 'submitted_by_user_id' => $actor->id,
                    'private_file_id' => $file->id, 'submitted_at' => now(),
                ]);
                $booking = $locked->booking;
                foreach ([$booking->shopper->user, $booking->store->owner->user] as $participant) {
                    if (! $participant->is($actor)) {
                        $this->notifications->handle($participant, 'payment.dispute.updated', 'Dispute update', "The dispute for booking #{$booking->id} has new evidence.", ['payment_dispute_id' => $locked->id], $booking->id);
                    }
                }

                return $evidence;
            });

            return $result;
        } finally {
            $stagedEvidence->cleanupIfUnreferenced();
        }
    }
}
