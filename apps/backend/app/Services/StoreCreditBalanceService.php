<?php

namespace App\Services;

use App\Models\Store;

final class StoreCreditBalanceService
{
    /** At or below this many available credits the owner is warned (credits_low, store.credits_low). */
    public const LOW_AVAILABLE = 5;

    /** @return array{credit_balance: int, reserved_credits: int, available_credits: int} */
    public function for(Store $store): array
    {
        $store->loadMissing('settings');
        $balance = (int) $store->creditLedgerEntries()->sum('delta');
        $reserved = (int) ($store->settings?->reserved_parcel_count ?? 0);

        return [
            'credit_balance' => $balance,
            'reserved_credits' => $reserved,
            'available_credits' => max($balance - $reserved, 0),
        ];
    }
}
