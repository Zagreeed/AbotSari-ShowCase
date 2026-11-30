<?php

namespace Database\Factories;

use App\Enums\ClaimVerificationResult;
use App\Models\ClaimCredential;
use App\Models\ClaimVerification;
use App\Models\Parcel;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<ClaimVerification> */
class ClaimVerificationFactory extends Factory
{
    protected $model = ClaimVerification::class;

    public function definition(): array
    {
        return [
            'claim_credential_id' => ClaimCredential::factory(),
            'parcel_id' => fn (array $attributes): int => ClaimCredential::query()->findOrFail($attributes['claim_credential_id'])->parcel_id,
            'store_id' => fn (array $attributes): int => Parcel::query()->findOrFail($attributes['parcel_id'])->booking->store_id,
            'verified_by_store_owner_profile_id' => fn (array $attributes): int => Store::query()->findOrFail($attributes['store_id'])->store_owner_profile_id,
            'request_id' => Str::uuid(),
            'result' => ClaimVerificationResult::Valid,
            'verified_at' => now(),
            'expires_at' => now()->addMinutes(2),
        ];
    }
}
