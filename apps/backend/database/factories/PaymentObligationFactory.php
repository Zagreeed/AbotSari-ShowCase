<?php

namespace Database\Factories;

use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentObligationType;
use App\Models\Booking;
use App\Models\Parcel;
use App\Models\PaymentObligation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentObligation>
 */
class PaymentObligationFactory extends Factory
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
            'obligation_type' => PaymentObligationType::CodPrincipal,
            'direction' => PaymentDirection::Inbound,
            'due_stage' => PaymentDueStage::Activation,
            'amount' => fake()->randomFloat(2, 1, 5000),
            'currency' => 'PHP',
        ];
    }
}
