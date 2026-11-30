<?php

namespace Database\Factories;

use App\Models\PaymentAdjustment;
use App\Models\PaymentAdjustmentEvidence;
use App\Models\PrivateFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PaymentAdjustmentEvidence> */
class PaymentAdjustmentEvidenceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'payment_adjustment_id' => PaymentAdjustment::factory(),
            'submitted_by_user_id' => User::factory()->shopper(),
            'private_file_id' => PrivateFile::factory(),
            'submitted_at' => now(),
        ];
    }
}
