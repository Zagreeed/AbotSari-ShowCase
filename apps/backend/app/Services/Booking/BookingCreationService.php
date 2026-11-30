<?php

namespace App\Services\Booking;

use App\Actions\Booking\IssueBookingCredential;
use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Data\Booking\CreateBookingData;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\DeferredCodStatus;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreSetting;
use App\Services\StoreEligibilityService;
use Illuminate\Support\Str;

final class BookingCreationService
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly RecordBookingActivity $activity,
        private readonly StoreEligibilityService $eligibility,
        private readonly BookingPricingService $pricing,
        private readonly IssueBookingCredential $bookingCredentials,
    ) {}

    public function create(ShopperProfile $shopper, CreateBookingData $data): Booking
    {
        /** @var Booking $booking */
        $booking = $this->idempotency->model(
            $shopper->user,
            'booking.create',
            $data->idempotencyKey,
            $data->fingerprint(),
            fn (): Booking => $this->createBooking($shopper, $data),
        );

        return $booking->load(['store.settings', 'parcels.deferredCodRecord', 'paymentReceiverSnapshots']);
    }

    private function createBooking(ShopperProfile $shopper, CreateBookingData $data): Booking
    {
        $store = Store::query()->with(['owner.user', 'paymentMethods'])->lockForUpdate()->findOrFail($data->storeId);
        $settings = StoreSetting::query()->where('store_id', $store->id)->lockForUpdate()->first();
        $store->setRelation('settings', $settings);
        // CreateBookingData contains a validated non-negative COD amount with at most two decimal places.
        $deferredRequested = collect($data->parcels)->contains(fn (array $parcel): bool => $parcel['deferred_cod_requested']);
        if ($deferredRequested) {
            $shopper->ensureDeferredCodEligible();
        }
        $result = $this->eligibility->evaluate(
            $store,
            $data->paymentMethod,
            $data->bookingType,
            $deferredRequested,
            $data->deferredCodTotal(),
            true,
            $data->parcelCount(),
            $data->parcels,
        );
        $this->ensureEligible($result->reasons);

        $now = now();
        $paymentBreakdown = $this->pricing->calculatePaymentBreakdown($settings, $data->paymentMethod, $data->parcels);
        $pricing = $paymentBreakdown['service_fee'];
        $booking = $shopper->bookings()->create([
            'store_id' => $store->id,
            'booking_type' => $data->bookingType,
            'status' => BookingStatus::Pending,
            'service_fee' => $pricing['combined_service_fee'],
            'submitted_pricing_snapshot' => [...$paymentBreakdown, 'deferred_reimbursement_estimates' => $this->pricing->deferredEstimates($settings, $data->parcels)],
            'currency' => 'PHP',
            'payment_method' => $data->paymentMethod,
            'payment_status' => PaymentStatus::Pending,
            'payment_workflow_version' => 2,
            'response_deadline_at' => $data->bookingType === BookingType::OnDemand ? $now->copy()->addMinutes((int) config('booking.on_demand_response_minutes')) : null,
            'notes' => $data->notes,
            'accepted_terms_version' => $data->termsVersion,
            'terms_accepted_at' => $now,
            'client_request_id' => (string) Str::uuid(),
        ]);
        foreach ($data->parcels as $index => $parcelData) {
            $lineItem = $pricing['line_items'][$index];
            $parcel = $booking->parcels()->create([
                'position' => $index + 1,
                'courier_name' => $parcelData['courier_name'],
                'tracking_number' => $parcelData['tracking_number'],
                'description' => $parcelData['description'],
                'size_category' => $parcelData['size_category'],
                'content_category' => $parcelData['content_category'],
                'is_cod' => $parcelData['is_cod'],
                'cod_amount' => $parcelData['is_cod'] ? $parcelData['cod_amount'] : '0.00',
                'cod_funding_mode' => $paymentBreakdown['cod']['parcels'][$index]['cod_funding_mode'],
                'digital_payment_provider' => $paymentBreakdown['cod']['parcels'][$index]['digital_payment_provider'],
                'digital_cod_amount' => $paymentBreakdown['cod']['parcels'][$index]['digital_cod_amount'],
                'cash_cod_amount' => $paymentBreakdown['cod']['parcels'][$index]['cash_cod_amount'],
                'cod_conversion_rate' => $paymentBreakdown['cod']['parcels'][$index]['cod_conversion_rate'],
                'cod_conversion_fee' => $paymentBreakdown['cod']['parcels'][$index]['cod_conversion_fee'],
                'digital_expected_total' => $paymentBreakdown['cod']['parcels'][$index]['digital_expected_total'],
                'cash_expected_total' => $paymentBreakdown['cod']['parcels'][$index]['cash_expected_total'],
                'allocated_fee' => $lineItem['allocated_fee'],
                'expected_from' => $parcelData['expected_from'],
                'expected_until' => $parcelData['expected_until'],
                'reservation_expires_at' => null,
            ]);
            if ($parcelData['deferred_cod_requested']) {
                $parcel->deferredCodRecord()->create([
                    'cod_amount' => $parcelData['cod_amount'],
                    'max_coverage' => $settings->max_deferred_cod_amount,
                    'status' => DeferredCodStatus::Pending,
                    'requested_at' => $now,
                ]);
            }
        }
        if ($data->bookingType === BookingType::WalkIn) {
            $this->bookingCredentials->handle($booking);
        }
        $this->activity->handle(
            $booking,
            $shopper->user,
            'booking.created',
            null,
            $booking->status->value,
            ['booking_type' => $booking->booking_type->value, 'parcel_count' => $data->parcelCount()],
            [
                ['user' => $shopper->user, 'type' => 'booking.confirmed', 'title' => 'Booking confirmed', 'message' => 'Your booking was submitted successfully.'],
                // A walk-in shopper hands the parcels over at the counter, so the owner needs no alert.
                ...match ($data->bookingType) {
                    BookingType::WalkIn => [],
                    BookingType::OnDemand => [['user' => $store->owner->user, 'type' => 'booking.submitted', 'title' => 'Urgent On-Demand request', 'message' => 'Respond to request #'.$booking->id.' within '.config('booking.on_demand_response_minutes').' minutes.']],
                    default => [['user' => $store->owner->user, 'type' => 'booking.submitted', 'title' => 'New booking', 'message' => "New booking request #{$booking->id} needs review."]],
                },
            ],
        );

        return $booking;
    }

    /** @param list<string> $reasons */
    private function ensureEligible(array $reasons): void
    {
        // More specific than the generic method/funding errors below, and the only one that tells the
        // shopper what to do instead, so it is checked first when both apply.
        if (in_array('on_demand_deferred_service_fee_must_be_cash', $reasons, true)) {
            throw new BusinessRuleException('ON_DEMAND_CASH_UNSUPPORTED', 'A Deferred-COD booking pays its service fee in cash at the store when you claim.');
        }
        if (array_intersect($reasons, ['on_demand_service_fee_cash_unsupported', 'on_demand_cash_cod_funding_unsupported']) !== []) {
            throw new BusinessRuleException('ON_DEMAND_CASH_UNSUPPORTED', 'On-Demand bookings are paid online because the shopper is away from the store.');
        }
        if (array_intersect($reasons, ['pre_scheduled_service_fee_cash_unsupported', 'pre_scheduled_cash_cod_funding_unsupported']) !== []) {
            throw new BusinessRuleException('PRE_SCHEDULED_CASH_UNSUPPORTED', 'Pre-Scheduled bookings are paid online because you are not at the store when it accepts.');
        }
        if (in_array('payment_method_unsupported', $reasons, true) || in_array('payment_methods_unavailable', $reasons, true)) {
            throw new BusinessRuleException('PAYMENT_METHOD_UNSUPPORTED', 'The selected payment method is not enabled for this store.');
        }
        if (in_array('cash_cod_funding_unsupported', $reasons, true)) {
            throw new BusinessRuleException('CASH_COD_FUNDING_UNSUPPORTED', 'Cash COD funding is not enabled for this store.');
        }
        if (in_array('digital_cod_provider_unsupported', $reasons, true)) {
            throw new BusinessRuleException('DIGITAL_COD_PROVIDER_UNSUPPORTED', 'The selected digital COD provider is not configured for this store.');
        }
        if (array_intersect($reasons, ['deferred_cod_requires_cod', 'deferred_cod_booking_type_unsupported', 'deferred_cod_disabled', 'deferred_cod_limit_exceeded']) !== []) {
            throw new BusinessRuleException('DEFERRED_COD_NOT_ELIGIBLE', 'This booking is not eligible for Deferred COD.');
        }
        if (array_diff($reasons, ['capacity_full', 'parcel_credits_exhausted']) !== []) {
            throw new BusinessRuleException('STORE_NOT_BOOKABLE', 'The selected store is not bookable.');
        }
        if (in_array('capacity_full', $reasons, true)) {
            throw new BusinessRuleException('CAPACITY_EXCEEDED', 'The selected store has no remaining capacity.');
        }
        if (in_array('parcel_credits_exhausted', $reasons, true)) {
            throw new BusinessRuleException('PARCEL_CREDITS_EXHAUSTED', 'The selected store does not have enough parcel credits.');
        }
    }
}
