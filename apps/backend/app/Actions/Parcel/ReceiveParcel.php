<?php

namespace App\Actions\Parcel;

use App\Actions\Claim\IssueClaimCredential;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\CreditLedgerEntryType;
use App\Enums\ParcelStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreOwnerProfile;
use App\Models\StoreSetting;
use App\Services\Files\PrivateImageStorage;
use App\Services\Payment\CourierSettlementEligibility;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class ReceiveParcel
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity, private IssueClaimCredential $credentials, private PrivateImageStorage $images, private CourierSettlementEligibility $eligibility) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, UploadedFile $photo, string $key): Booking
    {
        $checksum = hash_file('sha256', $photo->getRealPath());
        $payload = ['booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'photo_sha256' => $checksum];
        /** @var Booking|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($owner->user, 'parcel.receive', $key, $payload);
        if ($replayed) {
            return $replayed->load(['store.settings', 'parcels.deferredCodRecord']);
        }

        $stagedPhoto = StagedPrivateUpload::image($this->images, $photo, 'booking-receipts');

        try {
            /** @var Booking $result */
            $result = $this->idempotency->model($owner->user, 'parcel.receive', $key, $payload, function () use ($owner, $booking, $parcel, $stagedPhoto): Booking {
                $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
                $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
                $settings = StoreSetting::query()->where('store_id', $locked->store_id)->lockForUpdate()->firstOrFail();
                if ($locked->status !== BookingStatus::Active || $lockedParcel->status !== ParcelStatus::Pending) {
                    throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'This parcel cannot be received in its current state.', 409);
                }
                if ($lockedParcel->reservation_expires_at?->isPast()) {
                    throw new BusinessRuleException('BOOKING_RESPONSE_EXPIRED', 'The parcel reservation has expired.', 409);
                }
                if ($lockedParcel->reservation_expires_at === null) {
                    throw new BusinessRuleException('BOOKING_RESERVATION_INVALID', 'The parcel does not have an active delivery reservation.', 409);
                }
                $eligibility = $this->eligibility->forReceipt($locked, $lockedParcel, true);
                if (! $eligibility['is_eligible']) {
                    $code = in_array('courier_settlement_required', $eligibility['blocking_reasons'], true) ? 'COURIER_SETTLEMENT_REQUIRED'
                        : (in_array('unresolved_refund', $eligibility['blocking_reasons'], true) ? 'COURIER_SETTLEMENT_REFUND_UNRESOLVED'
                            : (in_array('payment_dispute_gate_blocked', $eligibility['blocking_reasons'], true) ? 'PAYMENT_DISPUTE_GATE_BLOCKED' : 'PAYMENT_GATE_BLOCKED'));
                    throw new BusinessRuleException($code, 'The parcel is not eligible for receipt.', 409);
                }
                if ($settings->reserved_parcel_count < 1) {
                    throw new BusinessRuleException('CAPACITY_EXCEEDED', 'No capacity reservation exists for this booking.', 409);
                }
                $creditBalance = (int) StoreCreditLedgerEntry::query()
                    ->where('store_id', $locked->store_id)
                    ->lockForUpdate()
                    ->get()
                    ->sum('delta');
                if ($creditBalance < (int) $settings->reserved_parcel_count) {
                    throw new BusinessRuleException('PARCEL_CREDITS_EXHAUSTED', 'The store does not have enough parcel credits for this reservation.', 409);
                }

                $file = $stagedPhoto->persist($owner->user_id);
                $lockedParcel->update([
                    'receipt_photo_file_id' => $file->id,
                    'status' => ParcelStatus::Received,
                    'received_by_store_owner_profile_id' => $owner->id,
                    'received_at' => now(),
                ]);
                $settings->decrement('reserved_parcel_count');
                $settings->increment('current_parcel_count');
                StoreCreditLedgerEntry::create([
                    'store_id' => $locked->store_id,
                    'booking_id' => $locked->id,
                    'parcel_id' => $lockedParcel->id,
                    'actor_user_id' => $owner->user_id,
                    'entry_type' => CreditLedgerEntryType::ParcelDebit,
                    'delta' => -1,
                    'source_key' => "parcel-receipt:{$lockedParcel->id}",
                    'metadata' => ['reason' => 'parcel_received'],
                    'occurred_at' => now(),
                ]);
                $this->credentials->handle($lockedParcel, 'parcel_received');
                $this->activity->handle($locked, $owner->user, 'parcel.received', 'pending', 'received', ['parcel_id' => $lockedParcel->id], [
                    ['user' => $locked->shopper->user, 'title' => 'Parcel received', 'message' => 'Your parcel is ready for claim.'],
                ]);
                $this->activity->handle($locked, $owner->user, 'claim_qr.ready', null, null, ['parcel_id' => $lockedParcel->id], [
                    ['user' => $locked->shopper->user, 'title' => 'Claim QR ready', 'message' => 'Your secure parcel claim credential is ready.'],
                ]);

                return $locked;
            });

            return $result->load(['store.settings', 'parcels.deferredCodRecord']);
        } finally {
            $stagedPhoto->cleanupIfUnreferenced();
        }
    }
}
