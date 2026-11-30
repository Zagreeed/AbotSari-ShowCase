<?php

namespace Database\Factories;

use App\Enums\BookingCredentialStatus;
use App\Models\Booking;
use App\Models\BookingCredential;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<BookingCredential>
 */
class BookingCredentialFactory extends Factory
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
            'token_hash' => hash('sha256', Str::random(64)),
            'generation' => 1,
            'status' => BookingCredentialStatus::Active,
            'generated_at' => now(),
            'expires_at' => now()->addDay(),
        ];
    }
}
