<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Models\Booking;
use App\Models\PaymentReceiverSnapshot;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentReceiverSnapshot>
 */
class PaymentReceiverSnapshotFactory extends Factory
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
            'provider' => PaymentMethod::Gcash,
            'account_identifier' => fake()->numerify('09#########'),
            'masked_identifier' => '09*******'.fake()->numerify('##'),
            'payment_instructions' => fake()->sentence(),
        ];
    }
}
