<?php

namespace Database\Factories;

use App\Models\ShopperProfile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ShopperProfile> */
class ShopperProfileFactory extends Factory
{
    protected $model = ShopperProfile::class;

    public function definition(): array
    {
        return ['user_id' => User::factory()->shopper(), 'default_address' => fake()->address()];
    }
}
