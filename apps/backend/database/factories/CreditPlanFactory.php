<?php

namespace Database\Factories;

use App\Models\CreditPlan;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<CreditPlan> */
class CreditPlanFactory extends Factory
{
    protected $model = CreditPlan::class;

    public function definition(): array
    {
        $name = fake()->unique()->word();

        return ['code' => Str::slug($name), 'name' => ucfirst($name), 'parcel_credits' => 10, 'price' => 100, 'currency' => 'PHP', 'is_active' => true];
    }
}
