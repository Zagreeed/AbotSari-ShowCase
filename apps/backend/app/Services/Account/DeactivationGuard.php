<?php

namespace App\Services\Account;

use App\Exceptions\BusinessRuleException;
use App\Models\User;

final class DeactivationGuard
{
    public function ensureAllowed(User $user): void
    {
        $blocked = $this->reasons($user);
        if ($blocked !== []) {
            throw new BusinessRuleException(
                'ACCOUNT_DEACTIVATION_BLOCKED',
                'The account has unresolved operational or payment obligations.',
                409,
                ['reasons' => $blocked],
            );
        }
    }

    /** @return list<string> what still needs the account; empty when it may be deactivated */
    public function reasons(User $user): array
    {
        return $user->shopperProfile ? $this->shopperBlocked($user) : $this->ownerBlocked($user);
    }

    /** @return list<string> */
    private function shopperBlocked(User $user): array
    {
        $bookings = $user->shopperProfile->bookings();
        $reasons = [];
        if ((clone $bookings)->whereNotIn('status', ['completed', 'cancelled', 'declined', 'expired'])->exists()) {
            $reasons[] = 'non_terminal_bookings';
        }
        if ((clone $bookings)->whereHas('parcels', fn ($parcels) => $parcels->where('status', 'received'))->exists()) {
            $reasons[] = 'held_parcels';
        }
        if ((clone $bookings)->whereNotIn('status', ['cancelled', 'declined', 'expired'])->where('payment_status', '!=', 'confirmed')->exists()) {
            $reasons[] = 'unpaid_payments';
        }
        if ((clone $bookings)->whereHas('parcels.deferredCodRecord', fn ($records) => $records->whereIn('status', ['pending', 'paid_by_store']))->exists()) {
            $reasons[] = 'deferred_cod';
        }

        return $reasons;
    }

    /** @return list<string> */
    private function ownerBlocked(User $user): array
    {
        if (! $user->storeOwnerProfile) {
            return [];
        }
        $stores = $user->storeOwnerProfile->stores();
        $reasons = [];
        if ((clone $stores)->whereHas('bookings', fn ($bookings) => $bookings->whereIn('status', ['pending', 'payment_required', 'active']))->exists()) {
            $reasons[] = 'active_bookings';
        }
        if ((clone $stores)->whereHas('bookings.parcels', fn ($parcels) => $parcels->where('status', 'received'))->exists()) {
            $reasons[] = 'held_parcels';
        }
        if ((clone $stores)->whereHas('bookings.paymentReferences', fn ($payments) => $payments->whereIn('purpose', ['service_fee', 'booking_payment'])->whereIn('status', ['submitted', 'cash_due']))->exists()) {
            $reasons[] = 'payment_reviews';
        }
        if ((clone $stores)->whereHas('bookings.parcels.deferredCodRecord', fn ($records) => $records->whereIn('status', ['pending', 'paid_by_store']))->exists()) {
            $reasons[] = 'deferred_cod';
        }
        if ((clone $stores)->whereHas('creditPurchases', fn ($purchases) => $purchases->whereIn('status', ['pending', 'submitted']))->exists()) {
            $reasons[] = 'credit_purchases';
        }
        if ((clone $stores)->where('application_status', 'pending_review')->exists()) {
            $reasons[] = 'pending_application';
        }

        return $reasons;
    }
}
