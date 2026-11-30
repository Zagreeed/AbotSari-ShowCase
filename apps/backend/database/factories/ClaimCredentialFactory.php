<?php

namespace Database\Factories;

use App\Enums\ClaimCredentialStatus;
use App\Models\ClaimCredential;
use App\Models\Parcel;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<ClaimCredential> */
class ClaimCredentialFactory extends Factory
{
    protected $model = ClaimCredential::class;

    public function definition(): array
    {
        return ['parcel_id' => Parcel::factory(), 'token_hash' => hash('sha256', Str::random(64)), 'generation' => 1, 'status' => ClaimCredentialStatus::Active, 'generated_at' => now(), 'expires_at' => now()->addMinutes(10)];
    }
}
