<?php

namespace App\Services\Booking;

use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Support\Money;

/** Creates the immutable, acceptance-time payment matrix for workflow v2. */
final class CreateActivationObligations
{
    public function handle(Booking $booking): void
    {
        $booking->loadMissing(['parcels.deferredCodRecord', 'paymentReceiverSnapshots']);
        $snapshots = $booking->paymentReceiverSnapshots->keyBy(fn (PaymentReceiverSnapshot $snapshot): string => $snapshot->provider->value);

        // A booking that settles at claim owes nothing before activation: its cash service fee is
        // collected at the counter with the first reimbursement. It stays booking-level, because it
        // is one fee for receiving, holding and releasing every parcel — anchoring it to a chosen
        // parcel would strand it if that parcel expired while another was claimed.
        $this->create(
            $booking,
            null,
            PaymentObligationType::ServiceFee,
            $booking->payment_method,
            (string) $booking->service_fee,
            'service-fee',
            $booking->settlesAtClaim() ? PaymentDueStage::Claim : PaymentDueStage::Activation,
            $booking->payment_method === PaymentMethod::Cash ? null : $snapshots->get($booking->payment_method->value)?->id,
        );

        foreach ($booking->parcels as $parcel) {
            if ($parcel->deferredCodRecord) {
                $this->create($booking, $parcel->id, PaymentObligationType::DeferredCodReimbursement, null, (string) $parcel->deferredCodRecord->cod_amount, "deferred:{$parcel->deferredCodRecord->id}", PaymentDueStage::Claim);

                continue;
            }
            $this->create($booking, $parcel->id, PaymentObligationType::CodPrincipal, PaymentMethod::Cash, (string) $parcel->cash_cod_amount, "cash-principal:{$parcel->id}");
            $provider = $parcel->digital_payment_provider;
            $this->create($booking, $parcel->id, PaymentObligationType::CodPrincipal, $provider, (string) $parcel->digital_cod_amount, "digital-principal:{$parcel->id}", PaymentDueStage::Activation, $provider ? $snapshots->get($provider->value)?->id : null);
            $this->create($booking, $parcel->id, PaymentObligationType::CodConversionFee, $provider, (string) $parcel->cod_conversion_fee, "conversion:{$parcel->id}", PaymentDueStage::Activation, $provider ? $snapshots->get($provider->value)?->id : null);
        }
    }

    private function create(Booking $booking, ?int $parcelId, PaymentObligationType $type, ?PaymentMethod $method, string $amount, string $suffix, PaymentDueStage $stage = PaymentDueStage::Activation, ?int $snapshotId = null): void
    {
        if (Money::toCents($amount) === 0) {
            return;
        }
        if ($method && $method !== PaymentMethod::Cash && ! $snapshotId) {
            throw new BusinessRuleException('PAYMENT_RECEIVER_UNAVAILABLE', 'A required digital receiving account is unavailable.', 409);
        }
        PaymentObligation::query()->firstOrCreate(['source_key' => "v2:{$booking->id}:{$suffix}"], [
            'booking_id' => $booking->id, 'parcel_id' => $parcelId, 'obligation_type' => $type,
            'direction' => PaymentDirection::Inbound, 'due_stage' => $stage, 'payment_method' => $method,
            'payment_receiver_snapshot_id' => $snapshotId, 'amount' => $amount, 'currency' => $booking->currency,
        ]);
    }
}
