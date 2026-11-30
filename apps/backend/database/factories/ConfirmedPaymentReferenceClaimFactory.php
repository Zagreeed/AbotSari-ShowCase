<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Models\ConfirmedPaymentReferenceClaim;
use App\Models\PaymentReference;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ConfirmedPaymentReferenceClaim> */
class ConfirmedPaymentReferenceClaimFactory extends Factory
{
    public function definition(): array
    {
        return [
            'store_id' => Store::factory(),
            'payment_reference_id' => PaymentReference::factory(),
            'provider' => PaymentMethod::Gcash,
            'reference_fingerprint' => hash('sha256', fake()->uuid()),
            'is_backfill' => false,
            'claimed_at' => now(),
        ];
    }
}
