<?php

namespace Database\Factories;

use App\Models\PaymentAllocationIntent;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PaymentAllocationIntent> */
class PaymentAllocationIntentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'payment_reference_id' => PaymentReference::factory(),
            'payment_obligation_id' => PaymentObligation::factory(),
            'amount' => '1.00',
            'currency' => 'PHP',
        ];
    }
}
