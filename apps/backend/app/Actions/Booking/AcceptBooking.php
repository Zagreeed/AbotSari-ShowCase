<?php

namespace App\Actions\Booking;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PaymentReceiverSnapshot;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreOwnerProfile;
use App\Models\StorePaymentMethod;
use App\Models\StoreSetting;
use App\Services\Booking\BookingCredentialService;
use App\Services\Booking\BookingPricingService;
use App\Services\Booking\CodPricingService;
use App\Services\Booking\CreateActivationObligations;
use App\Services\StoreEligibilityService;
use App\Support\Money;
use Illuminate\Support\Collection;

final class AcceptBooking
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly RecordBookingActivity $activity,
        private readonly StoreEligibilityService $eligibility,
        private readonly BookingCredentialService $credentials,
        private readonly BookingPricingService $pricing,
        private readonly CodPricingService $codPricing,
        private readonly CreateActivationObligations $obligations,
        private readonly ActivateBookingIfReady $activation,
    ) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, string $key, ?string $bookingQr = null): Booking
    {
        /** @var Booking $result */
        $result = $this->idempotency->model(
            $owner->user,
            'booking.accept',
            $key,
            ['booking_id' => $booking->id, 'booking_qr_hash' => $bookingQr ? hash('sha256', $bookingQr) : null],
            fn (): Booking => $this->accept($owner, $booking->id, $bookingQr),
            participantUserIds: [(int) $booking->shopper->user_id],
        );

        return $result->load($this->responseRelations());
    }

    private function accept(StoreOwnerProfile $owner, int $bookingId, ?string $bookingQr): Booking
    {
        $booking = Booking::query()->lockForUpdate()->findOrFail($bookingId);
        $parcels = $booking->parcels()->with('deferredCodRecord')->lockForUpdate()->get();
        $settings = StoreSetting::query()->where('store_id', $booking->store_id)->lockForUpdate()->firstOrFail();
        $methods = StorePaymentMethod::query()->where('store_id', $booking->store_id)->lockForUpdate()->get();
        $this->credentials->consumeForDecision($booking, $bookingQr, $owner->user);
        StoreCreditLedgerEntry::query()->where('store_id', $booking->store_id)->lockForUpdate()->get();

        $this->ensureDecisionAllowed($booking);
        if ($booking->booking_type === BookingType::PreScheduled && $parcels->contains(fn (Parcel $parcel): bool => $parcel->expected_until === null)) {
            throw new BusinessRuleException('BOOKING_SCHEDULE_REQUIRED', 'Every pre-scheduled parcel requires a delivery date before acceptance.', 409);
        }
        $store = $booking->store()->with('owner.user')->firstOrFail();
        $store->setRelation('settings', $settings);
        $store->setRelation('paymentMethods', $methods);
        $this->ensureEligible($store, $booking, $parcels);
        $now = now();
        $this->applyFinalPricing($booking, $settings, $parcels);
        $this->snapshotDeferredReimbursement($booking, $settings, $parcels, $now);
        $this->reserveCapacity($settings, $parcels->count());
        $this->snapshotReceivers($booking, $methods, $parcels);

        // Nothing is owed before activation on an all-Deferred On-Demand booking, so no payment
        // window opens: a 30-minute deadline with no obligation behind it can only expire wrongly.
        $settlesAtClaim = $booking->settlesAtClaim();

        $booking->update([
            'status' => BookingStatus::PaymentRequired,
            'accepted_at' => $now,
            'payment_due_at' => $settlesAtClaim ? null : $now->copy()->addMinutes((int) config('booking.payment_due_minutes')),
            'payment_correction_due_at' => null,
            'payment_review_paused_at' => null,
            'payment_review_reference_id' => null,
            'payment_status' => $booking->payment_method === PaymentMethod::Cash && ! $settlesAtClaim ? PaymentStatus::CashDue : PaymentStatus::Pending,
            'payment_workflow_version' => 2,
            'store_terms_version_snapshot' => (string) config('booking.terms_version'),
            'store_terms_snapshot' => $this->termsSnapshot($settings),
        ]);

        $booking->load(['parcels.deferredCodRecord', 'paymentReceiverSnapshots']);
        $this->obligations->handle($booking);
        $this->createCashAttempt($booking, $now);
        // Returns the booking unchanged unless every activation obligation is satisfied, which for
        // a claim-settled booking is vacuously true because it has none. Everything else still
        // waits at `payment_required` for the shopper to pay.
        $booking = $this->activation->handle($booking)->load(['parcels.deferredCodRecord', 'paymentReceiverSnapshots']);
        $activated = $booking->status === BookingStatus::Active;
        $this->activity->handle(
            $booking,
            $owner->user,
            'booking.accepted',
            BookingStatus::Pending->value,
            BookingStatus::PaymentRequired->value,
            ['payment_due_at' => $booking->payment_due_at?->toIso8601String()],
            [['user' => $booking->shopper->user, 'title' => 'Booking accepted', 'message' => $this->acceptedMessage($booking, $store, $activated)]],
        );

        return $booking;
    }

    private function acceptedMessage(Booking $booking, Store $store, bool $activated): string
    {
        $cash = $booking->paymentReferences()->where('status', PaymentStatus::CashDue)->value('amount');
        $message = match (true) {
            $activated => 'Your booking is active. Pay the service fee and COD in cash when you claim.',
            $cash !== null => "{$store->name} accepted your booking. Bring PHP {$cash} in cash to activate it.",
            default => "{$store->name} accepted your booking. Complete payment to activate it.",
        };

        return $booking->booking_type === BookingType::OnDemand
            ? "{$message} Ask your courier to deliver to {$store->name}."
            : $message;
    }

    /** @param Collection<int, Parcel> $parcels */
    private function snapshotDeferredReimbursement(Booking $booking, StoreSetting $settings, Collection $parcels, $acceptedAt): void
    {
        foreach ($parcels as $parcel) {
            $record = $parcel->deferredCodRecord;
            if (! $record) {
                continue;
            }

            $digital = $this->codPricing->calculateDeferredReimbursement($settings, (string) $record->cod_amount, PaymentMethod::Gcash);
            $record->update([
                'currency' => $booking->currency,
                'conversion_enabled_snapshot' => $digital['conversion_enabled'],
                'conversion_rate_snapshot' => $digital['conversion_rate'],
                // The premium does not vary by method, so the digital calculation supplies it too.
                'premium_rate_snapshot' => $digital['premium_rate'],
                'premium_fee' => $digital['premium_fee'],
                'digital_conversion_fee' => $digital['conversion_fee'],
                'digital_reimbursement_total' => $digital['total_due'],
                'accepted_at' => $acceptedAt,
            ]);
        }
    }

    /** @param Collection<int, Parcel> $parcels */
    private function applyFinalPricing(Booking $booking, StoreSetting $settings, Collection $parcels): void
    {
        $parcelInput = $parcels->map(fn (Parcel $parcel): array => [
            'size_category' => $parcel->size_category,
            'is_cod' => $parcel->is_cod,
            'deferred_cod_requested' => $parcel->deferredCodRecord !== null,
            'cod_amount' => (string) $parcel->cod_amount,
            'cod_funding_mode' => $parcel->cod_funding_mode,
            'digital_payment_provider' => $parcel->digital_payment_provider,
            'digital_cod_amount' => (string) $parcel->digital_cod_amount,
            'cash_cod_amount' => (string) $parcel->cash_cod_amount,
        ])->all();
        $breakdown = $this->pricing->calculatePaymentBreakdown($settings, $booking->payment_method, $parcelInput);

        $booking->service_fee = $breakdown['service_fee']['combined_service_fee'];
        $booking->save();

        foreach ($parcels->values() as $index => $parcel) {
            $serviceFee = $breakdown['service_fee']['line_items'][$index];
            $cod = $breakdown['cod']['parcels'][$index];
            $parcel->update([
                'allocated_fee' => $serviceFee['allocated_fee'],
                // A legacy pending booking created under the base-fee model is repriced here, so
                // no parcel it keeps is a covered base-fee parcel any more.
                'is_base_fee' => false,
                'cod_conversion_rate' => $cod['cod_conversion_rate'],
                'cod_conversion_fee' => $cod['cod_conversion_fee'],
                'digital_expected_total' => $cod['digital_expected_total'],
                'cash_expected_total' => $cod['cash_expected_total'],
            ]);
        }
    }

    private function ensureDecisionAllowed(Booking $booking): void
    {
        if ($booking->status !== BookingStatus::Pending) {
            throw new BusinessRuleException('BOOKING_INVALID_TRANSITION', 'Only a pending booking may be accepted.', 409);
        }
        if ($booking->booking_type === BookingType::OnDemand && $booking->response_deadline_at?->isPast()) {
            throw new BusinessRuleException('BOOKING_RESPONSE_EXPIRED', 'The response window for this booking has expired.', 409);
        }
    }

    /** @param Collection<int, Parcel> $parcels */
    private function ensureEligible($store, Booking $booking, Collection $parcels): void
    {
        if ($parcels->contains(fn (Parcel $parcel): bool => $parcel->deferredCodRecord !== null)) {
            $booking->shopper->ensureDeferredCodEligible();
        }
        $parcelInput = $parcels->map(fn (Parcel $parcel): array => [
            'is_cod' => $parcel->is_cod,
            'deferred_cod_requested' => $parcel->deferredCodRecord !== null,
            'cod_funding_mode' => $parcel->cod_funding_mode,
            'digital_payment_provider' => $parcel->digital_payment_provider,
        ])->all();
        $deferredCents = $parcels->sum(fn (Parcel $parcel): int => $parcel->deferredCodRecord ? Money::toCents((string) $parcel->deferredCodRecord->cod_amount) : 0);
        $result = $this->eligibility->evaluate(
            $store,
            $booking->payment_method,
            $booking->booking_type,
            $parcels->contains(fn (Parcel $parcel): bool => $parcel->deferredCodRecord !== null),
            Money::formatCents($deferredCents),
            true,
            $parcels->count(),
            $parcelInput,
        );
        if (in_array('on_demand_deferred_service_fee_must_be_cash', $result->reasons, true)) {
            throw new BusinessRuleException('ON_DEMAND_CASH_UNSUPPORTED', 'This Deferred-COD booking carries an online service fee it can no longer use. Decline it and ask the shopper to book again.', metadata: ['reasons' => $result->reasons]);
        }
        if (array_intersect($result->reasons, ['on_demand_service_fee_cash_unsupported', 'on_demand_cash_cod_funding_unsupported']) !== []) {
            // Blaming the store would be wrong: the booking itself carries a cash choice that
            // On-Demand no longer allows, and no cash can reach the counter to settle it.
            throw new BusinessRuleException('ON_DEMAND_CASH_UNSUPPORTED', 'This On-Demand booking was created with a cash payment the shopper cannot make while away from the store. Decline it and ask the shopper to book again.', metadata: ['reasons' => $result->reasons]);
        }
        if (array_intersect($result->reasons, ['pre_scheduled_service_fee_cash_unsupported', 'pre_scheduled_cash_cod_funding_unsupported']) !== []) {
            throw new BusinessRuleException('PRE_SCHEDULED_CASH_UNSUPPORTED', 'This Pre-Scheduled booking was created with a cash payment the shopper cannot make before activation. Decline it and ask the shopper to book again.', metadata: ['reasons' => $result->reasons]);
        }
        if ($result->reasons !== []) {
            throw new BusinessRuleException('STORE_NOT_BOOKABLE', 'The selected store is not bookable.', metadata: ['reasons' => $result->reasons]);
        }
    }

    private function reserveCapacity(StoreSetting $settings, int $count): void
    {
        $updated = StoreSetting::query()->whereKey($settings->id)
            ->whereRaw('current_parcel_count + reserved_parcel_count + ? <= max_parcel_capacity', [$count])
            ->increment('reserved_parcel_count', $count);
        if ($updated !== 1) {
            throw new BusinessRuleException('CAPACITY_EXCEEDED', 'The selected store has no remaining capacity.', 409);
        }
    }

    /** @param Collection<int, StorePaymentMethod> $methods @param Collection<int, Parcel> $parcels */
    private function snapshotReceivers(Booking $booking, Collection $methods, Collection $parcels): void
    {
        $providers = $parcels->pluck('digital_payment_provider')->filter()->push($booking->payment_method)
            ->filter(fn (PaymentMethod $method): bool => $method !== PaymentMethod::Cash)->unique(fn (PaymentMethod $method): string => $method->value);

        // A claim-settled booking reimburses in cash only, so it needs no digital receiver snapshot —
        // and snapshotting one would fail the store for an account it will never be paid through.
        if (! $booking->settlesAtClaim() && $parcels->contains(fn (Parcel $parcel): bool => $parcel->deferredCodRecord !== null)) {
            $deferredProviders = $methods->filter(fn (StorePaymentMethod $method): bool => $method->is_enabled
                && in_array($method->method, PaymentMethod::digital(), true));
            $providers = $providers->concat($deferredProviders->pluck('method'))
                ->unique(fn (PaymentMethod $method): string => $method->value);
        }

        foreach ($providers as $provider) {
            $method = $methods->first(fn (StorePaymentMethod $candidate): bool => $candidate->method === $provider && $candidate->is_enabled);
            if (! $method || ! filled($method->account_identifier)) {
                throw new BusinessRuleException('PAYMENT_RECEIVER_UNAVAILABLE', 'A required digital receiving account is unavailable.', 409);
            }
            $identifier = (string) $method->account_identifier;
            PaymentReceiverSnapshot::query()->create([
                'booking_id' => $booking->id,
                'provider' => $provider,
                'account_identifier' => $identifier,
                'masked_identifier' => $this->mask($identifier),
                'payment_instructions' => $method->instructions,
                'private_qr_file_id' => null,
            ]);
        }
    }

    private function createCashAttempt(Booking $booking, $now): void
    {
        $cashCents = $booking->paymentObligations()
            ->where('direction', PaymentDirection::Inbound)
            ->where('due_stage', PaymentDueStage::Activation)
            ->where('payment_method', PaymentMethod::Cash)
            ->get()
            ->sum(fn ($obligation): int => Money::toCents((string) $obligation->amount));
        if ($cashCents === 0) {
            return;
        }
        $booking->paymentReferences()->create([
            'purpose' => PaymentPurpose::BookingPayment,
            'submitted_by_user_id' => $booking->shopper->user_id,
            'payment_method' => PaymentMethod::Cash,
            'amount' => Money::formatCents($cashCents),
            'expected_amount' => Money::formatCents($cashCents),
            'variance_amount' => '0.00',
            'currency' => $booking->currency,
            'status' => PaymentStatus::CashDue,
            'submitted_at' => $now,
        ]);
    }

    /** @return array<string, string|bool> */
    private function termsSnapshot(StoreSetting $settings): array
    {
        return [
            'small_parcel_fee' => (string) $settings->small_parcel_fee,
            'medium_parcel_fee' => (string) $settings->medium_parcel_fee,
            'cod_conversion_enabled' => (bool) $settings->cod_conversion_enabled,
            'cod_conversion_rate' => (string) $settings->cod_conversion_rate,
            'mixed_cod_funding_enabled' => (bool) $settings->mixed_cod_funding_enabled,
        ];
    }

    private function mask(string $identifier): string
    {
        $visible = mb_substr($identifier, -4);

        return str_repeat('*', max(4, mb_strlen($identifier) - mb_strlen($visible))).$visible;
    }

    /** @return list<string> */
    private function responseRelations(): array
    {
        return ['store.settings', 'shopper.user', 'parcels.deferredCodRecord', 'paymentReceiverSnapshots', 'paymentObligations.allocations', 'paymentReferences'];
    }
}
