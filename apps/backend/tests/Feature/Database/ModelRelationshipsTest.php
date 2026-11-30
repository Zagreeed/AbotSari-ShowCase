<?php

use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\BookingCredential;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\PaymentAllocation;
use App\Models\PaymentDispute;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Models\PaymentReference;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreOwnerProfile;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('casts the unified user role and exposes role profiles', function () {
    $user = new User(['role' => UserRole::Shopper->value]);

    expect($user->role)->toBe(UserRole::Shopper)
        ->and($user->shopperProfile())->toBeInstanceOf(HasOne::class)
        ->and($user->storeOwnerProfile())->toBeInstanceOf(HasOne::class)
        ->and($user->administratorProfile())->toBeInstanceOf(HasOne::class)
        ->and($user->devices())->toBeInstanceOf(HasMany::class)
        ->and($user->notifications())->toBeInstanceOf(HasMany::class);
});

it('connects ownership discovery booking and custody models', function () {
    expect((new StoreOwnerProfile)->user())->toBeInstanceOf(BelongsTo::class)
        ->and((new StoreOwnerProfile)->stores())->toBeInstanceOf(HasMany::class)
        ->and((new ShopperProfile)->bookings())->toBeInstanceOf(HasMany::class)
        ->and((new Store)->owner())->toBeInstanceOf(BelongsTo::class)
        ->and((new Store)->settings())->toBeInstanceOf(HasOne::class)
        ->and((new Store)->bookings())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->shopper())->toBeInstanceOf(BelongsTo::class)
        ->and((new Booking)->store())->toBeInstanceOf(BelongsTo::class)
        ->and((new Booking)->parcels())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->bookingCredentials())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->paymentReceiverSnapshots())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->paymentObligations())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->paymentAdjustments())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->paymentDisputes())->toBeInstanceOf(HasMany::class)
        ->and((new Parcel)->claimCredentials())->toBeInstanceOf(HasMany::class)
        ->and((new Parcel)->paymentObligations())->toBeInstanceOf(HasMany::class)
        ->and((new BookingCredential)->booking())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentReceiverSnapshot)->booking())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentObligation)->booking())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentObligation)->allocations())->toBeInstanceOf(HasMany::class)
        ->and((new PaymentAllocation)->paymentReference())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentAllocation)->obligation())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentAdjustment)->obligations())->toBeInstanceOf(HasMany::class)
        ->and((new PaymentDispute)->obligation())->toBeInstanceOf(BelongsTo::class)
        ->and((new PaymentReference)->allocations())->toBeInstanceOf(HasMany::class)
        ->and((new Booking)->events())->toBeInstanceOf(HasMany::class);
});

it('persists the core ownership and booking graph', function () {
    $booking = Booking::factory()->create();
    $parcel = $booking->parcels()->create([
        'position' => 1,
        'size_category' => 'small', 'content_category' => 'other',
        'is_cod' => false,
        'cod_amount' => 0,
        'allocated_fee' => '25.00',
        'is_base_fee' => true,
        'status' => 'pending',
    ]);

    expect($booking->fresh()->shopper)->toBeInstanceOf(ShopperProfile::class)
        ->and($booking->store->owner)->toBeInstanceOf(StoreOwnerProfile::class)
        ->and($booking->fresh()->parcels->first()->is($parcel))->toBeTrue()
        ->and($booking->shopper->user->role)->toBe(UserRole::Shopper);
});
