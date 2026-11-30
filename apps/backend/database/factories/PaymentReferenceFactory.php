<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\PaymentReference;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PaymentReference>
 */
class PaymentReferenceFactory extends Factory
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
            'purpose' => PaymentPurpose::BookingPayment,
            'submitted_by_user_id' => User::factory()->shopper(),
            'payment_method' => PaymentMethod::Gcash,
            'amount' => fake()->randomFloat(2, 1, 5000),
            'expected_amount' => fn (array $attributes): mixed => $attributes['amount'],
            'variance_amount' => '0.00',
            'currency' => 'PHP',
            'external_reference' => fake()->unique()->bothify('REF-########'),
            'status' => PaymentStatus::Submitted,
            'submitted_at' => now(),
        ];
    }
}
