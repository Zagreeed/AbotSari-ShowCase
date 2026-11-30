<?php

namespace App\Actions\Parcel;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PrivateFile;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class ReplaceReceiptPhoto
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly PrivateImageStorage $images,
        private readonly QueuePrivateFileCleanup $cleanup,
        private readonly RecordBookingActivity $activity,
    ) {}

    public function handle(User $actor, Booking $booking, Parcel $parcel, UploadedFile $photo, string $key): Booking
    {
        $checksum = hash_file('sha256', $photo->getRealPath());
        $payload = ['booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'photo_sha256' => $checksum];
        /** @var Booking|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($actor, 'parcel.receipt_photo.replace', $key, $payload);
        if ($replayed) {
            return $replayed->load('parcels');
        }

        $stagedPhoto = StagedPrivateUpload::image($this->images, $photo, 'booking-receipts');
        $cleanupEventId = null;

        try {
            /** @var Booking $result */
            $result = $this->idempotency->model($actor, 'parcel.receipt_photo.replace', $key, $payload, function () use ($actor, $booking, $parcel, $stagedPhoto, &$cleanupEventId): Booking {
                $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->whereKey($parcel->id)->with('receiptPhoto')->lockForUpdate()->firstOrFail();
                if ($lockedParcel->status !== ParcelStatus::Received) {
                    throw new BusinessRuleException('PARCEL_PHOTO_REPLACEMENT_CLOSED', 'The receipt photo may only be replaced while the parcel is received.', 409);
                }

                $file = $stagedPhoto->persist($actor->id);
                $old = $lockedParcel->receiptPhoto;
                $lockedParcel->update(['receipt_photo_file_id' => $file->id]);
                if ($old) {
                    $event = $this->cleanup->record($old->disk, $old->path, PrivateFile::class, $old->id, $old->metadata ?? []);
                    $cleanupEventId = $event->id;
                    $old->delete();
                }
                $this->activity->handle($locked, $actor, 'parcel.receipt_photo.replaced', metadata: ['parcel_id' => $lockedParcel->id, 'old_file_id' => $old?->id, 'new_file_id' => $file->id]);

                return $locked;
            });
        } finally {
            $stagedPhoto->cleanupIfUnreferenced();
        }

        if ($cleanupEventId) {
            $this->cleanup->process($cleanupEventId);
        }

        return $result->load('parcels');
    }
}
