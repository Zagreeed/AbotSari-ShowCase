<?php

namespace Database\Factories;

use App\Enums\CreditPurchaseStatus;
use App\Models\CreditPlan;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<StoreCreditPurchase> */
class StoreCreditPurchaseFactory extends Factory
{
    protected $model = StoreCreditPurchase::class;

    public function definition(): array
    {
        return ['store_id' => Store::factory(), 'credit_plan_id' => CreditPlan::factory(), 'plan_code' => 'bronze', 'plan_name' => 'Bronze', 'parcel_credits' => 10, 'amount' => 100, 'currency' => 'PHP', 'status' => CreditPurchaseStatus::Pending, 'client_request_id' => Str::uuid()];
    }
}
