<?php

namespace App\Services;

use App\Data\StoreEligibilityResult;
use App\Enums\BookingType;
use App\Enums\PaymentMethod;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Store;

final class StoreEligibilityService
{
    public function __construct(private readonly StoreCreditBalanceService $credits) {}

    /**
     * The booking types this store's payment setup can serve, following the service-fee rules in
     * evaluate(): Walk-In takes cash; Pre-Scheduled needs a digital wallet; On-Demand needs a digital
     * wallet, or Deferred COD, whose all-deferred bookings pay the fee in cash at the counter. A zero
     * Deferred COD limit fits no COD parcel, so it never opens On-Demand. Store-wide availability (credits, capacity, setup) stays in is_bookable.
     *
     * @return list<string>
     */
    public function bookingTypes(Store $store): array
    {
        $store->loadMissing(['settings', 'paymentMethods']);
        $enabled = $store->paymentMethods->where('is_enabled', true);
        $cash = $enabled->contains(fn ($method): bool => $method->method === PaymentMethod::Cash);
        $digital = $enabled->contains(fn ($method): bool => $method->method !== PaymentMethod::Cash);
        $types = [];
        if ($cash || $digital) {
            $types[] = BookingType::WalkIn->value;
        }
        if ($digital) {
            $types[] = BookingType::PreScheduled->value;
        }
        $deferred = $store->settings?->deferred_cod_enabled && $this->cents((string) $store->settings->max_deferred_cod_amount) > 0;
        if ($digital || ($cash && $deferred)) {
            $types[] = BookingType::OnDemand->value;
        }

        return $types;
    }

    /**
     * @param  string|null  $codAmount  HTTP-validated non-negative decimal amount with at most two fractional digits.
     * @param  array<int, array<string, mixed>>  $parcels
     */
    public function evaluate(
        Store $store,
        ?PaymentMethod $paymentMethod = null,
        ?BookingType $bookingType = null,
        bool $deferredCod = false,
        ?string $codAmount = null,
        bool $isCod = true,
        int $parcelCount = 1,
        array $parcels = [],
    ): StoreEligibilityResult {
        $store->loadMissing(['owner.user', 'settings', 'paymentMethods']);
        $reasons = [];

        if (! $store->owner || ! $store->owner->user) {
            $reasons[] = 'owner_unavailable';
        } elseif (! $store->owner->user->is_active) {
            $reasons[] = 'owner_inactive';
        }
        if ($store->application_status !== StoreApplicationStatus::Approved) {
            $reasons[] = 'application_unapproved';
        }
        if ($store->listing_status !== StoreListingStatus::Active) {
            $reasons[] = 'listing_inactive';
        }
        if ($store->setup_completed_at === null) {
            $reasons[] = 'setup_incomplete';
        }
        if (! $store->settings) {
            $reasons[] = 'settings_unavailable';
        } elseif ($store->settings->current_parcel_count + $store->settings->reserved_parcel_count + $parcelCount > $store->settings->max_parcel_capacity) {
            $reasons[] = 'capacity_full';
        }

        $enabled = $store->paymentMethods->where('is_enabled', true)->pluck('method')->map(fn (PaymentMethod $method): string => $method->value);
        if ($enabled->isEmpty()) {
            $reasons[] = 'payment_methods_unavailable';
        } elseif ($paymentMethod && ! $enabled->contains($paymentMethod->value)) {
            $reasons[] = 'payment_method_unsupported';
        }

        // On-Demand is requested by a shopper who is already away from home, so no cash can reach
        // the counter before activation. The service fee and any COD prefunding have to be digital;
        // cash reappears only at claim.
        //
        // The exception is a booking whose every COD parcel is Deferred: nothing at all is owed
        // before activation, the shopper is at the counter when they claim, and the premise of
        // Deferred COD is that they have no online money right now. There the service fee is cash,
        // and it is *required* to be cash — permitting either would make "no online payment before
        // activation" a client-side habit rather than a guarantee.
        //
        // Pre-Scheduled is requested remotely too, and the shopper does not control when the store
        // accepts — so the 30-minute payment window opens at a moment they cannot plan a counter
        // visit around. It is paid online with no exception; cash belongs to Walk-In.
        $onDemand = $bookingType === BookingType::OnDemand;
        $preScheduled = $bookingType === BookingType::PreScheduled;
        $codParcels = array_filter($parcels, fn (array $parcel): bool => (bool) ($parcel['is_cod'] ?? false));
        $allDeferred = $codParcels !== [] && ! array_filter($codParcels, fn (array $parcel): bool => ! ($parcel['deferred_cod_requested'] ?? false));
        if ($onDemand && $paymentMethod === PaymentMethod::Cash && ! $allDeferred) {
            $reasons[] = 'on_demand_service_fee_cash_unsupported';
        }
        if ($onDemand && $paymentMethod !== null && $paymentMethod !== PaymentMethod::Cash && $allDeferred) {
            $reasons[] = 'on_demand_deferred_service_fee_must_be_cash';
        }
        if ($preScheduled && $paymentMethod === PaymentMethod::Cash) {
            $reasons[] = 'pre_scheduled_service_fee_cash_unsupported';
        }

        foreach ($parcels as $parcel) {
            if (! ($parcel['is_cod'] ?? false) || ($parcel['deferred_cod_requested'] ?? false)) {
                continue;
            }
            $mode = $parcel['cod_funding_mode'] ?? null;
            if (in_array($mode instanceof \BackedEnum ? $mode->value : $mode, ['cash', 'mixed'], true) && ! $enabled->contains(PaymentMethod::Cash->value)) {
                $reasons[] = 'cash_cod_funding_unsupported';
            }
            if ($onDemand && in_array($mode instanceof \BackedEnum ? $mode->value : $mode, ['cash', 'mixed'], true)) {
                $reasons[] = 'on_demand_cash_cod_funding_unsupported';
            }
            if ($preScheduled && in_array($mode instanceof \BackedEnum ? $mode->value : $mode, ['cash', 'mixed'], true)) {
                $reasons[] = 'pre_scheduled_cash_cod_funding_unsupported';
            }
            if (in_array($mode instanceof \BackedEnum ? $mode->value : $mode, ['digital', 'mixed'], true)) {
                $provider = $parcel['digital_payment_provider'] ?? null;
                $provider = $provider instanceof PaymentMethod ? $provider : PaymentMethod::tryFrom((string) $provider);
                $method = $store->paymentMethods->first(fn ($method): bool => $method->method === $provider);
                if (! $method?->is_enabled || ! filled($method->account_identifier)) {
                    $reasons[] = 'digital_cod_provider_unsupported';
                }
            }
        }

        if ($deferredCod) {
            if (! $isCod) {
                $reasons[] = 'deferred_cod_requires_cod';
            }
            if ($bookingType !== null && $bookingType !== BookingType::OnDemand) {
                $reasons[] = 'deferred_cod_booking_type_unsupported';
            }
            if (! $store->settings?->deferred_cod_enabled) {
                $reasons[] = 'deferred_cod_disabled';
            } elseif ($codAmount !== null && $this->cents($codAmount) > $this->cents((string) $store->settings->max_deferred_cod_amount)) {
                $reasons[] = 'deferred_cod_limit_exceeded';
            }
        }

        if ($this->credits->for($store)['available_credits'] < $parcelCount) {
            $reasons[] = 'parcel_credits_exhausted';
        }
        $reasons = array_values(array_unique($reasons));

        return new StoreEligibilityResult($reasons === [], $reasons);
    }

    /**
     * Convert a validated, non-negative decimal amount with at most two
     * fractional digits to integer cents. Negative values are unsupported.
     */
    private function cents(string $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad(substr($fraction, 0, 2), 2, '0');
    }
}
