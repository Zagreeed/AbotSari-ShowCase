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
use App\Models\StoreOwnerProfile;
use App\Services\Payment\AllocatePaymentAttempt;
use App\Services\Payment\ClaimConfirmedPaymentReference;
use App\Services\Payment\DeferredCodReimbursement;
use App\Support\Money;

final class ConfirmDeferredCodReimbursement
{
    public function __construct(
        private RunIdempotently $idempotency,
        private RecordBookingActivity $activity,
        private DeferredCodReimbursement $reimbursement,
        private AllocatePaymentAttempt $allocations,
        private ClaimConfirmedPaymentReference $referenceClaim,
    ) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, PaymentMethod $method, ?string $externalReference, string $key): DeferredCodRecord
    {
        /** @var DeferredCodRecord $result */
        $result = $this->idempotency->model($owner->user, 'deferred_cod.confirm_reimbursement', $key, [
            'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'payment_method' => $method->value, 'external_reference' => $externalReference,
        ], function () use ($owner, $booking, $parcel, $method, $externalReference): DeferredCodRecord {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
            $record = DeferredCodRecord::query()->where('parcel_id', $lockedParcel->id)->lockForUpdate()->first();
            if (! $record || ! in_array($record->status, [DeferredCodStatus::PaidByStore, DeferredCodStatus::Defaulted], true)) {
                throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Deferred COD is not awaiting reimbursement.', 409);
            }
            $obligations = $this->reimbursement->bind($locked, $lockedParcel, $record, $method);
            if ($method === PaymentMethod::Cash) {
                // Principal plus any premium: server-priced from the bound obligations, so the
                // reference can never be confirmed for less than it allocates.
                $cashTotal = Money::formatCents($obligations->sum(fn ($obligation): int => Money::toCents((string) $obligation->amount)));
                $reference = PaymentReference::query()->create([
                    'booking_id' => $locked->id,
                    'deferred_cod_record_id' => $record->id,
                    'purpose' => PaymentPurpose::DeferredCodReimbursement,
                    'submitted_by_user_id' => $owner->user_id,
                    'verified_by_user_id' => $owner->user_id,
                    'payment_method' => PaymentMethod::Cash,
                    'amount' => $cashTotal,
                    'expected_amount' => $cashTotal,
                    'variance_amount' => '0.00',
                    'currency' => $record->currency ?? $locked->currency,
                    'status' => PaymentStatus::CashDue,
                    'submitted_at' => now(),
                ]);
                foreach ($obligations as $obligation) {
                    $reference->allocationIntents()->create([
                        'payment_obligation_id' => $obligation->id,
                        'amount' => $obligation->amount,
                        'currency' => $reference->currency,
                    ]);
                }
                $this->allocations->handle($reference);
                $reference->update(['status' => PaymentStatus::Confirmed, 'verified_at' => now()]);
            } else {
                $reference = PaymentReference::query()
                    ->where('deferred_cod_record_id', $record->id)
                    ->where('purpose', PaymentPurpose::DeferredCodReimbursement->value)
                    ->where('payment_method', $method->value)
                    ->where('external_reference', $externalReference)
                    ->where('status', PaymentStatus::Submitted->value)
                    ->where('amount', $record->digital_reimbursement_total)
                    ->where('expected_amount', $record->digital_reimbursement_total)
                    ->whereHas('allocationIntents')
                    ->with('allocationIntents')
                    ->lockForUpdate()->latest('id')->first();
                if (! $reference) {
                    throw new BusinessRuleException('DEFERRED_COD_REIMBURSEMENT_REQUIRED', 'No matching reimbursement reference was found.', 409);
                }
                if (Money::toCents((string) $reference->allocationIntents->sum('amount')) !== Money::toCents((string) $record->digital_reimbursement_total)) {
                    throw new BusinessRuleException('DEFERRED_COD_REIMBURSEMENT_REQUIRED', 'The reimbursement allocation plan is incomplete.', 409);
                }
                $this->allocations->handle($reference);
                $this->referenceClaim->handle($reference->fresh(['booking']));
                $reference->update(['status' => PaymentStatus::Confirmed, 'verified_by_user_id' => $owner->user_id, 'verified_at' => now()]);
            }
            if (! $this->reimbursement->allClaimObligationsSatisfied($lockedParcel, true)) {
                throw new BusinessRuleException('DEFERRED_COD_REIMBURSEMENT_REQUIRED', 'Every parcel reimbursement obligation must be satisfied before completion.', 409);
            }
            $from = $record->status->value;
            $record->update(['status' => DeferredCodStatus::Reimbursed, 'reimbursed_at' => now()]);
            $this->activity->handle($locked, $owner->user, 'deferred_cod.reimbursed', $from, 'reimbursed', ['parcel_id' => $lockedParcel->id], [
                ['user' => $locked->shopper->user, 'title' => 'Reimbursement confirmed', 'message' => 'The store confirmed your COD reimbursement.'],
            ]);

            return $record;
        });

        return $result;
    }
}
