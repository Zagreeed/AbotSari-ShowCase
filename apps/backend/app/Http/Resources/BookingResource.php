<?php

namespace App\Http\Resources;

use App\Enums\BookingStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentReference;
use App\Models\ShopperProfile;
use App\Services\Booking\BookingEarnings;
use App\Services\StoreCreditBalanceService;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Booking */
class BookingResource extends JsonResource
{
    protected static function newCollection($resource): AnonymousResourceCollection
    {
        return new BookingResourceCollection($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'store_id' => (int) $this->store_id,
            'booking_type' => $this->booking_type->value,
            'status' => $this->status->value,
            'service_fee' => $this->service_fee,
            'currency' => $this->currency,
            'service_fee_payment_method' => $this->payment_method->value,
            'payment_status' => $this->payment_status->value,
            'response_deadline_at' => $this->response_deadline_at?->toIso8601String(),
            'payment_due_at' => $this->payment_due_at?->toIso8601String(),
            'payment_correction_due_at' => $this->payment_correction_due_at?->toIso8601String(),
            'payment_review_paused_at' => $this->payment_review_paused_at?->toIso8601String(),
            'payment_deadline_at' => $this->paymentDeadline()?->toIso8601String(),
            'decision_requires_booking_qr' => (bool) $this->booking_type->decisionRequiresBookingQr(),
            // Whether the owning store could take this pending request right now: one space and one
            // credit per parcel, the same arithmetic as the booking quote.
            'acceptance_check' => $this->when(
                $this->status === BookingStatus::Pending
                    && $this->relationLoaded('store') && $this->store->relationLoaded('settings')
                    && $request->user()?->storeOwnerProfile?->id === $this->store->store_owner_profile_id,
                fn (): array => $this->acceptanceCheck(),
            ),
            // What the shopper still owes before activation, per method (cash and each wallet).
            'payment_outstanding' => $this->whenLoaded('paymentObligations', fn (): array => $this->activationOutstanding()),
            // Booking payments still waiting on the store: a receipt to verify or cash to collect.
            'open_payment_references' => $this->whenLoaded('paymentReferences', fn () => PaymentReferenceSummaryResource::collection(
                $this->paymentReferences
                    ->whereIn('purpose', [PaymentPurpose::ServiceFee, PaymentPurpose::BookingPayment])
                    ->whereIn('status', [PaymentStatus::Submitted, PaymentStatus::CashDue])
                    ->sortBy('submitted_at')
                    ->values()
            )),
            'payment_review_state' => $this->whenLoaded('paymentReferences', fn (): array => [
                'submitted_attempts' => $this->paymentReferences->where('status.value', 'submitted')->count(),
                'rejected_attempts' => $this->paymentReferences->filter(fn (PaymentReference $reference): bool => $reference->isReturnedProof())->count(),
                'is_paused' => $this->paymentReferences->where('status.value', 'submitted')->isNotEmpty(),
            ]),
            'accepted_at' => $this->accepted_at?->toIso8601String(),
            'activated_at' => $this->activated_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'declined_at' => $this->declined_at?->toIso8601String(),
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'expired_at' => $this->expired_at?->toIso8601String(),
            'notes' => $this->notes,
            'decision_reason' => $this->decision_reason,
            'cancellation_reason' => $this->cancellation_reason,
            'submitted_pricing_snapshot' => $this->submitted_pricing_snapshot,
            'store' => $this->whenLoaded('store', fn (): array => [
                'id' => (int) $this->store->id,
                'name' => $this->store->name,
                'address' => $this->store->address,
                'barangay' => $this->store->barangay,
                'city' => $this->store->city,
            ]),
            'shopper' => $this->when($request->user()?->storeOwnerProfile !== null && $this->relationLoaded('shopper'), fn (): array => self::shopperName($this->shopper)),
            'parcels' => ParcelResource::collection($this->whenLoaded('parcels')),
            'parcel_summary' => $this->whenLoaded('parcels', fn (): array => $this->parcelSummary()),
            /** Completed, paid bookings, owner viewers only: service fee plus the COD conversion fees the store kept. */
            'earned' => $this->when(BookingEarnings::applies($this->resource) && $request->user()?->storeOwnerProfile !== null && $this->relationLoaded('parcels'), fn (): array => BookingEarnings::for($this->resource)),
            'fee_breakdown' => $this->whenLoaded('parcels', fn (): array => $this->feeBreakdown()),
            'payment_breakdown' => $this->whenLoaded('parcels', fn (): array => $this->paymentBreakdown()),
            'payment_receiver_instructions' => $this->when($this->mayViewInstructions($request) && $this->relationLoaded('paymentReceiverSnapshots'), fn () => PaymentReceiverInstructionsResource::collection($this->paymentReceiverSnapshots)),
            'payment_obligations' => $this->whenLoaded('paymentObligations', fn () => PaymentObligationResource::collection($this->paymentObligations)),
            'payment_adjustments' => $this->whenLoaded('paymentAdjustments', fn () => PaymentAdjustmentResource::collection($this->paymentAdjustments)),
            'payment_disputes' => $this->whenLoaded('paymentDisputes', fn () => PaymentDisputeResource::collection($this->paymentDisputes)),
            /** The booking's own shopper only: their rating, or null when they have not rated yet. */
            'rating' => $this->when(
                $request->user()?->shopperProfile?->id === $this->shopper_profile_id && $this->relationLoaded('rating'),
                fn (): ?RatingResource => $this->rating ? new RatingResource($this->rating) : null,
            ),
            'allowed_actions' => $this->allowedActions($request),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** @return array{capacity: array{required: int, available: int, is_available: bool}, credits: array{required: int, available: int, is_available: bool}} */
    private function acceptanceCheck(): array
    {
        $required = $this->parcels->count();
        $settings = $this->store->settings;
        $spaces = (int) max((int) $settings?->max_parcel_capacity - (int) $settings?->current_parcel_count - (int) $settings?->reserved_parcel_count, 0);
        $credits = (int) app(StoreCreditBalanceService::class)->for($this->store)['available_credits'];

        return [
            'capacity' => ['required' => $required, 'available' => $spaces, 'is_available' => $spaces >= $required],
            'credits' => ['required' => $required, 'available' => $credits, 'is_available' => $credits >= $required],
        ];
    }

    /** @return array{total: int, pending: int, received: int, claimed: int, expired: int} */
    private function parcelSummary(): array
    {
        return [
            'total' => $this->parcels->count(),
            'pending' => $this->parcels->where('status.value', 'pending')->count(),
            'received' => $this->parcels->where('status.value', 'received')->count(),
            'claimed' => $this->parcels->where('status.value', 'claimed')->count(),
            'expired' => $this->parcels->where('status.value', 'expired')->count(),
        ];
    }

    /**
     * @return array{
     *     combined_service_fee: string,
     *     line_items: list<array{parcel_id: int, parcel_index: int, size_category: string, allocated_fee: string, is_base_fee: bool}>
     * }
     */
    private function feeBreakdown(): array
    {
        // `is_base_fee` is true only on bookings accepted under the retired base-fee model; each
        // parcel's `allocated_fee` is its true share either way, so the sum is still the booking fee.
        return [
            'combined_service_fee' => (string) $this->service_fee,
            'line_items' => $this->parcels->map(fn ($parcel): array => [
                'parcel_id' => (int) $parcel->id,
                'parcel_index' => (int) ((int) $parcel->position - 1),
                'size_category' => $parcel->size_category->value,
                'allocated_fee' => (string) $parcel->allocated_fee,
                'is_base_fee' => (bool) $parcel->is_base_fee,
            ])->values(),
        ];
    }

    /** @return array<string, mixed> */
    private function paymentBreakdown(): array
    {
        $serviceFee = (string) $this->service_fee;
        $digital = 0;
        $cash = 0;
        $cod = 0;
        $conversion = 0;
        $hasUnknownCodTotals = false;
        $parcels = $this->parcels->map(function ($parcel) use (&$digital, &$cash, &$cod, &$conversion, &$hasUnknownCodTotals): array {
            $hasUnknownCodTotals = $hasUnknownCodTotals
                || $parcel->digital_expected_total === null
                || $parcel->cash_expected_total === null
                || $parcel->cod_conversion_fee === null;

            if (! $hasUnknownCodTotals) {
                $digital += Money::toCents($parcel->digital_expected_total);
                $cash += Money::toCents($parcel->cash_expected_total);
                $conversion += Money::toCents($parcel->cod_conversion_fee);
            }

            $cod += Money::toCents((string) $parcel->cod_amount);

            return [
                'parcel_id' => (int) $parcel->id,
                'parcel_index' => (int) $parcel->position - 1,
                'cod_amount' => $parcel->cod_amount,
                'cod_funding_mode' => $parcel->cod_funding_mode->value,
                'digital_payment_provider' => $parcel->digital_payment_provider?->value,
                'digital_cod_amount' => $parcel->digital_cod_amount,
                'cash_cod_amount' => $parcel->cash_cod_amount,
                'cod_conversion_rate' => $parcel->cod_conversion_rate,
                'cod_conversion_fee' => $parcel->cod_conversion_fee,
                'digital_expected_total' => $parcel->digital_expected_total,
                'cash_expected_total' => $parcel->cash_expected_total,
            ];
        })->values();
        $serviceCents = Money::toCents($serviceFee);
        if ($this->payment_method->value === 'cash') {
            $cash += $serviceCents;
        } else {
            $digital += $serviceCents;
        }

        return [
            'service_fee' => ['amount' => $serviceFee, 'payment_method' => $this->payment_method->value],
            'parcels' => $parcels,
            'totals' => [
                'service_fee' => $serviceFee,
                'cod_amount' => Money::formatCents($cod),
                'cod_conversion_fee' => $hasUnknownCodTotals ? null : Money::formatCents($conversion),
                'digital_due' => $hasUnknownCodTotals ? null : Money::formatCents($digital),
                'cash_due' => $hasUnknownCodTotals ? null : Money::formatCents($cash),
                'grand_total' => $hasUnknownCodTotals ? null : Money::formatCents($digital + $cash),
            ],
        ];
    }

    private function mayViewInstructions(Request $request): bool
    {
        $user = $request->user();

        return $user?->shopperProfile?->id === $this->shopper_profile_id
            || $user?->storeOwnerProfile?->id === $this->store?->store_owner_profile_id;
    }

    /** @return list<string> */
    private function allowedActions(Request $request): array
    {
        if ($this->status === BookingStatus::PaymentRequired) {
            if ($request->user()?->shopperProfile?->id === $this->shopper_profile_id) {
                $actions = [];
                $withinSubmissionWindow = $this->payment_due_at?->isFuture() === true || $this->payment_correction_due_at?->isFuture() === true;
                if ($withinSubmissionWindow && $this->relationLoaded('paymentObligations') && $this->paymentObligations->contains(function ($obligation): bool {
                    $allocated = $obligation->relationLoaded('allocations')
                        ? $obligation->allocations->sum(fn ($allocation): int => Money::toCents((string) $allocation->amount))
                        : 0;

                    return $obligation->payment_method !== null
                        && $obligation->payment_method !== PaymentMethod::Cash
                        && $allocated < Money::toCents((string) $obligation->amount);
                })) {
                    $actions[] = 'submit_payment';
                }
                $actions[] = 'cancel';

                return $actions;
            }
            if ($request->user()?->storeOwnerProfile?->id === $this->store?->store_owner_profile_id
                && $this->payment_due_at?->isFuture() === true
                && $this->relationLoaded('paymentObligations')
                && $this->paymentObligations->contains(function ($obligation): bool {
                    $allocated = $obligation->relationLoaded('allocations')
                        ? $obligation->allocations->sum(fn ($allocation): int => Money::toCents((string) $allocation->amount))
                        : 0;

                    return $obligation->payment_method === PaymentMethod::Cash
                        && $allocated < Money::toCents((string) $obligation->amount);
                })) {
                return ['confirm_cash_payment'];
            }

            return [];
        }
        if ($this->status === BookingStatus::Active && $this->relationLoaded('paymentAdjustments')) {
            $actions = ['open_payment_dispute'];
            if ($request->user()?->shopperProfile?->id === $this->shopper_profile_id) {
                if ($this->paymentAdjustments->where('status.value', 'proposed')->isNotEmpty()) {
                    $actions[] = 'approve_adjustment';
                }
                if ($this->relationLoaded('paymentObligations') && $this->paymentObligations->contains(function ($obligation): bool {
                    $allocated = $obligation->relationLoaded('allocations') ? $obligation->allocations->sum(fn ($allocation): int => Money::toCents((string) $allocation->amount)) : 0;

                    return $obligation->direction->value === 'inbound' && $obligation->due_stage->value === 'adjustment_resolution'
                        && $obligation->payment_method !== PaymentMethod::Cash && $allocated < Money::toCents((string) $obligation->amount);
                })) {
                    $actions[] = 'submit_payment';
                }
            }
            if ($request->user()?->storeOwnerProfile?->id === $this->store?->store_owner_profile_id) {
                $actions[] = 'propose_cod_adjustment';
                $actions[] = 'record_refund';
            }

            return array_values(array_unique($actions));
        }
        if ($this->status !== BookingStatus::Pending) {
            return [];
        }
        if ($request->user()?->shopperProfile?->id === $this->shopper_profile_id) {
            return ['cancel'];
        }
        if ($request->user()?->storeOwnerProfile?->id === $this->store?->store_owner_profile_id) {
            return ['accept', 'decline'];
        }

        return [];
    }

    public function withResponse(Request $request, $response): void
    {
        if ($this->mayViewInstructions($request)) {
            $response->headers->set('Cache-Control', 'no-store');
        }
    }

    /**
     * The owner-facing shopper identity: first name and last initial only.
     *
     * @return array{id: int, first_name: string, last_initial: string}
     */
    public static function shopperName(ShopperProfile $shopper): array
    {
        return [
            'id' => (int) $shopper->id,
            'first_name' => $shopper->user->first_name,
            'last_initial' => mb_substr($shopper->user->last_name, 0, 1).'.',
        ];
    }
}
