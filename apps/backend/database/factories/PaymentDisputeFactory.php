<?php

namespace Database\Factories;

use App\Enums\DisputeStatus;
use App\Models\PaymentDispute;
use App\Models\PaymentObligation;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentDispute>
 */
class PaymentDisputeFactory extends Factory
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
            'booking_id' => fn (array $attributes): int => PaymentObligation::query()->findOrFail($attributes['payment_obligation_id'])->booking_id,
            'parcel_id' => fn (array $attributes): ?int => PaymentObligation::query()->findOrFail($attributes['payment_obligation_id'])->parcel_id,
            'opened_by_user_id' => User::factory()->shopper(),
            'status' => DisputeStatus::Open,
            'summary' => fake()->sentence(),
            'opened_at' => now(),
        ];
    }
}
