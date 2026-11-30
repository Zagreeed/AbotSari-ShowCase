<?php

namespace Database\Factories;

use App\Models\PaymentDispute;
use App\Models\PaymentDisputeEvidence;
use App\Models\PrivateFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PaymentDisputeEvidence> */
class PaymentDisputeEvidenceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'payment_dispute_id' => PaymentDispute::factory(),
            'submitted_by_user_id' => User::factory()->shopper(),
            'private_file_id' => PrivateFile::factory(),
            'submitted_at' => now(),
        ];
    }
}
