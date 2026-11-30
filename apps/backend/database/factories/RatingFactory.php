<?php

namespace Database\Factories;

use App\Models\Booking;
use App\Models\Rating;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Rating> */
class RatingFactory extends Factory
{
    protected $model = Rating::class;

    public function definition(): array
    {
        $booking = Booking::factory()->create();

        return ['booking_id' => $booking->id, 'shopper_profile_id' => $booking->shopper_profile_id, 'store_id' => $booking->store_id, 'score' => fake()->numberBetween(1, 5), 'comment' => fake()->sentence(), 'is_visible' => true];
    }
}
