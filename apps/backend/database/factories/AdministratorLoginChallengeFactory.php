<?php

namespace Database\Factories;

use App\Models\AdministratorLoginChallenge;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/** @extends Factory<AdministratorLoginChallenge> */
class AdministratorLoginChallengeFactory extends Factory
{
    protected $model = AdministratorLoginChallenge::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory()->administrator(),
            'code_hash' => Hash::make(fake()->numerify('######')),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(10),
            'consumed_at' => null,
            'ip_address' => fake()->ipv4(),
        ];
    }
}
