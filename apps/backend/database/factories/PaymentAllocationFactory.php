<?php

namespace Database\Factories;

use App\Enums\PaymentStatus;
use App\Models\PaymentAllocation;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentAllocation>
 */
class PaymentAllocationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'payment_obligation_id' => PaymentObligation::factory(),
            'payment_reference_id' => function (array $attributes): int {
                $obligation = PaymentObligation::query()->findOrFail($attributes['payment_obligation_id']);

                return PaymentReference::factory()->create([
                    'booking_id' => $obligation->booking_id,
                    'amount' => $obligation->amount,
                    'status' => PaymentStatus::Confirmed,
                ])->id;
            },
            'amount' => fn (array $attributes): string => PaymentObligation::query()->findOrFail($attributes['payment_obligation_id'])->amount,
            'currency' => 'PHP',
            'allocated_at' => now(),
        ];
    }
}
