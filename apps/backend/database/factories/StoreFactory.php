<?php

namespace Database\Factories;

use App\Enums\CreditLedgerEntryType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Models\Store;
use App\Models\StoreOwnerProfile;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Store> */
class StoreFactory extends Factory
{
    protected $model = Store::class;

    public function definition(): array
    {
        return [
            'store_owner_profile_id' => StoreOwnerProfile::factory(),
            'name' => fake()->company(),
            'address' => fake()->streetAddress(),
            'barangay' => 'Barangay '.fake()->numberBetween(1, 100),
            'city' => fake()->city(),
            'latitude' => fake()->latitude(5, 19),
            'longitude' => fake()->longitude(116, 127),
            'application_status' => StoreApplicationStatus::Approved,
            'listing_status' => StoreListingStatus::Active,
            'submitted_at' => now(),
            'reviewed_at' => now(),
            'setup_completed_at' => now(),
        ];
    }

    /** Approved and listed, but the owner has not opened it from setup yet. */
    public function unsetup(): static
    {
        return $this->state(['setup_completed_at' => null]);
    }

    public function configure(): static
    {
        return $this->afterCreating(function (Store $store): void {
            $store->settings()->firstOrCreate([], [
                'small_parcel_fee' => 25,
                'medium_parcel_fee' => 35,
                'max_parcel_capacity' => 5,
                'current_parcel_count' => 0,
                'reserved_parcel_count' => 0,
                'deferred_cod_enabled' => false,
                'max_deferred_cod_amount' => 0,
            ]);
            $store->paymentMethods()->firstOrCreate(['method' => 'cash'], ['is_enabled' => true]);
            $store->creditLedgerEntries()->firstOrCreate(['source_key' => "factory-credit:{$store->id}"], [
                'actor_user_id' => $store->owner->user_id,
                'entry_type' => CreditLedgerEntryType::AdjustmentCredit,
                'delta' => 10,
                'occurred_at' => now(),
            ]);
        });
    }
}
