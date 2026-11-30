<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Models\Store;
use App\Models\StorePaymentMethod;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<StorePaymentMethod> */
class StorePaymentMethodFactory extends Factory
{
    protected $model = StorePaymentMethod::class;

    public function definition(): array
    {
        return [
            'store_id' => Store::factory(),
            'method' => PaymentMethod::Gcash,
            'is_enabled' => true,
            'account_identifier' => fake()->numerify('09#########'),
            'instructions' => fake()->sentence(),
        ];
    }
}
