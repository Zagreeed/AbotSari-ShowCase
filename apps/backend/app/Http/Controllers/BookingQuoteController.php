<?php

namespace App\Http\Controllers;

use App\Enums\BookingType;
use App\Enums\PaymentMethod;
use App\Http\Requests\Booking\BookingQuoteRequest;
use App\Models\Store;
use App\Services\Booking\BookingPricingService;
use App\Services\StoreCreditBalanceService;
use App\Services\StoreEligibilityService;
use Illuminate\Http\JsonResponse;

class BookingQuoteController extends Controller
{
    public function __invoke(
        BookingQuoteRequest $request,
        int $store,
        BookingPricingService $pricing,
        StoreEligibilityService $eligibility,
        StoreCreditBalanceService $credits,
    ): JsonResponse {
        $model = Store::query()->with(['owner.user', 'settings', 'paymentMethods'])->findOrFail($store);
        $parcels = $request->parcels();
        $deferredTotalCents = array_sum(array_map(fn (array $parcel): int => $parcel['deferred_cod_requested'] ? $this->cents($parcel['cod_amount']) : 0, $parcels));
        $deferredRequested = collect($parcels)->contains(fn (array $parcel): bool => $parcel['deferred_cod_requested']);
        $defaultRestricted = $deferredRequested && $request->user()->shopperProfile->hasUnresolvedDeferredCodDefault();
        $payment = $pricing->calculatePaymentBreakdown($model->settings, PaymentMethod::from($request->validated('service_fee_payment_method')), $parcels);
        $result = $eligibility->evaluate(
            $model,
            PaymentMethod::from($request->validated('service_fee_payment_method')),
            BookingType::from($request->validated('booking_type')),
            $deferredRequested,
            $this->money($deferredTotalCents),
            true,
            count($parcels),
            $parcels,
        );
        $credit = $credits->for($model);
        $availableCapacity = max((int) $model->settings->max_parcel_capacity - (int) $model->settings->current_parcel_count - (int) $model->settings->reserved_parcel_count, 0);

        return response()->json(['data' => [
            'combined_service_fee' => (string) $payment['service_fee']['combined_service_fee'],
            'line_items' => $payment['service_fee']['line_items'],
            'service_fee_payment_method' => $request->validated('service_fee_payment_method'),
            'payment_breakdown' => $payment,
            'capacity' => ['required' => count($parcels), 'available' => (int) $availableCapacity, 'is_available' => $availableCapacity >= count($parcels)],
            'credits' => ['required' => count($parcels), 'available' => (int) $credit['available_credits'], 'is_available' => $credit['available_credits'] >= count($parcels)],
            'is_available' => $result->isBookable && ! $defaultRestricted,
            'unavailable_reasons' => [...$result->reasons, ...($defaultRestricted ? ['deferred_cod_unresolved_default'] : [])],
            'deferred_reimbursement_estimates' => $pricing->deferredEstimates($model->settings, $parcels),
        ]]);
    }

    private function cents(string $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad(substr($fraction, 0, 2), 2, '0');
    }

    private function money(int $cents): string
    {
        return number_format($cents / 100, 2, '.', '');
    }
}
