<?php

namespace Database\Factories;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\ShopperProfile;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Booking> */
class BookingFactory extends Factory
{
    protected $model = Booking::class;

    public function definition(): array
    {
        return [
            'shopper_profile_id' => ShopperProfile::factory(),
            'store_id' => Store::factory(),
            'booking_type' => BookingType::PreScheduled,
            'status' => BookingStatus::Pending,
            'service_fee' => 25,
            'currency' => 'PHP',
            'payment_method' => PaymentMethod::Cash,
            'payment_status' => PaymentStatus::CashDue,
            'payment_workflow_version' => 1,
            'accepted_terms_version' => 'v1',
            'terms_accepted_at' => now(),
            'client_request_id' => Str::uuid(),
        ];
    }
}
