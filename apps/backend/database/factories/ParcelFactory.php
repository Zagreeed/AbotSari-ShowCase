<?php

namespace Database\Factories;

use App\Enums\CodFundingMode;
use App\Enums\ParcelContentCategory;
use App\Enums\ParcelSize;
use App\Enums\ParcelStatus;
use App\Models\Booking;
use App\Models\Parcel;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Parcel> */
class ParcelFactory extends Factory
{
    protected $model = Parcel::class;

    public function definition(): array
    {
        return [
            'booking_id' => Booking::factory(),
            'position' => 1,
            'tracking_number' => fake()->optional()->bothify('??########'),
            'description' => fake()->sentence(),
            'size_category' => ParcelSize::Small,
            'content_category' => fake()->randomElement(ParcelContentCategory::cases()),
            'is_cod' => false,
            'cod_amount' => 0,
            'cod_funding_mode' => CodFundingMode::None,
            'digital_cod_amount' => 0,
            'cash_cod_amount' => 0,
            'cod_conversion_rate' => 0,
            'cod_conversion_fee' => 0,
            'digital_expected_total' => 0,
            'cash_expected_total' => 0,
            'allocated_fee' => 25,
            'is_base_fee' => false,
            'expected_from' => now('Asia/Manila')->addDay()->toDateString(),
            'expected_until' => now('Asia/Manila')->addDays(3)->toDateString(),
            'status' => ParcelStatus::Pending,
        ];
    }
}
