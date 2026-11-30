<?php

namespace Database\Factories;

use App\Models\EmailVerificationCode;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/** @extends Factory<EmailVerificationCode> */
class EmailVerificationCodeFactory extends Factory
{
    protected $model = EmailVerificationCode::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory()->unverified(),
            'code_hash' => Hash::make(fake()->numerify('######')),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(15),
        ];
    }
}
