<?php

namespace Database\Factories;

use App\Models\Store;
use App\Models\StoreSetting;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<StoreSetting> */
class StoreSettingFactory extends Factory
{
    protected $model = StoreSetting::class;

    public function definition(): array
    {
        return [
            'store_id' => Store::factory(),
            'small_parcel_fee' => 25,
            'medium_parcel_fee' => 35,
            'max_parcel_capacity' => 5,
            'current_parcel_count' => 0,
            'reserved_parcel_count' => 0,
            'deferred_cod_enabled' => false,
            'max_deferred_cod_amount' => 0,
            'digital_cod_prefunding_enabled' => false,
            'cod_conversion_enabled' => false,
            'cod_conversion_rate' => 0,
            'max_digital_cod_amount' => 0,
            'mixed_cod_funding_enabled' => false,
        ];
    }
}
