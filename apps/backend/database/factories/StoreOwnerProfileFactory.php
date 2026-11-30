<?php

namespace Database\Factories;

use App\Models\StoreOwnerProfile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<StoreOwnerProfile> */
class StoreOwnerProfileFactory extends Factory
{
    protected $model = StoreOwnerProfile::class;

    public function definition(): array
    {
        return ['user_id' => User::factory()->storeOwner()];
    }
}
