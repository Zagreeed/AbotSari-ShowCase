<?php

namespace App\Actions\Parcel;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\ParcelIssueType;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\ParcelIssue;
use App\Models\StoreOwnerProfile;
use App\Services\Files\PrivateImageStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

/**
 * Records a delivery problem for administrator review. The parcel stays pending: a report is
 * evidence, not a custody decision (refusing the courier is RecordCourierRefusal).
 */
final class ReportParcelIssue
{
    public function __construct(private readonly RunIdempotently $idempotency, private readonly PrivateImageStorage $images, private readonly RecordBookingActivity $activity) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, ParcelIssueType $type, ?string $presentedReference, string $details, ?UploadedFile $evidence, string $key): ParcelIssue
    {
        $payload = [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'type' => $type->value,
            'presented_reference' => $presentedReference, 'details' => $details,
            'evidence_sha256' => $evidence ? hash_file('sha256', $evidence->getRealPath()) : null,
        ];
        /** @var ParcelIssue|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'parcel.issue', $key, $payload);
        if ($replayed) {
            return $replayed;
        }

        $staged = $evidence ? StagedPrivateUpload::image($this->images, $evidence, 'parcel-issue-evidence') : null;
        try {
            /** @var ParcelIssue $issue */
            $issue = $this->idempotency->model($owner->user, 'parcel.issue', $key, $payload, function () use ($owner, $booking, $parcel, $type, $presentedReference, $details, $staged): ParcelIssue {
                $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->lockForUpdate()->findOrFail($parcel->id);
                if ($locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Pending) {
                    throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Only an arriving parcel can have a delivery issue reported.', 409);
                }
                $file = $staged?->persist($owner->user_id);
                $issue = ParcelIssue::query()->create([
                    'parcel_id' => $lockedParcel->id, 'booking_id' => $locked->id, 'store_id' => $locked->store_id,
                    'reported_by_user_id' => $owner->user_id, 'type' => $type,
                    'presented_reference' => $presentedReference, 'details' => $details, 'evidence_file_id' => $file?->id,
                ]);
                $this->activity->handle($locked, $owner->user, 'parcel.issue_reported', metadata: [
                    'parcel_id' => $lockedParcel->id, 'parcel_issue_id' => $issue->id, 'type' => $type->value, 'has_evidence' => $file !== null,
                ], notifications: [[
                    'user' => $locked->shopper->user, 'title' => 'Parcel issue reported', 'message' => "{$locked->store->name} reported an issue with a parcel in booking #{$locked->id}.",
                ]]);

                return $issue;
            });

            return $issue;
        } finally {
            $staged?->cleanupIfUnreferenced();
        }
    }
}
