<?php

namespace Database\Factories;

use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentAdjustment>
 */
class PaymentAdjustmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'booking_id' => Booking::factory(),
            'parcel_id' => fn (array $attributes): int => Parcel::factory()->create(['booking_id' => $attributes['booking_id']])->id,
            'created_by_user_id' => User::factory()->shopper(),
            'adjustment_type' => AdjustmentType::CodIncrease,
            'status' => AdjustmentStatus::Proposed,
            'original_cod_amount' => '100.00',
            'revised_cod_amount' => '125.00',
            'reason' => fake()->sentence(),
            'proposed_at' => now(),
        ];
    }
}
