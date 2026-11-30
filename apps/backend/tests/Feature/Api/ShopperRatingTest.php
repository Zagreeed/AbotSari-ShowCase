<?php

use App\Enums\BookingStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->shopper = User::factory()->shopper()->create(['first_name' => 'Maria', 'last_name' => 'Santos']);
    $this->shopper->shopperProfile()->create();
    $this->store = Store::factory()->create();
    $this->booking = Booking::factory()->create([
        'shopper_profile_id' => $this->shopper->shopperProfile->id,
        'store_id' => $this->store->id,
        'status' => BookingStatus::Completed,
        'payment_status' => PaymentStatus::Confirmed,
        'service_fee' => '40.00',
        'completed_at' => now(),
    ]);
    $this->booking->parcels()->create(['position' => 1, 'size_category' => 'small', 'content_category' => 'other', 'allocated_fee' => '40.00', 'is_base_fee' => true, 'status' => ParcelStatus::Claimed, 'claimed_at' => now()]);
    $this->url = "/api/v1/bookings/{$this->booking->id}/rating";
    $this->asShopper = fn () => $this->withToken(bookingActor($this->shopper));
});

it('posts a rating with the edit deadline and the name the store sees', function () {
    $this->freezeSecond();

    ($this->asShopper)()->postJson($this->url, ['score' => 4, 'comment' => '  Quick and friendly.  '])
        ->assertCreated()
        ->assertJsonPath('data.score', 4)
        ->assertJsonPath('data.comment', 'Quick and friendly.')
        ->assertJsonPath('data.editable_until', now()->addDays(7)->toIso8601String())
        ->assertJsonPath('data.shopper.first_name', 'Maria')
        ->assertJsonPath('data.shopper.last_initial', 'S.');
});

it('stores a blank comment as no written review', function () {
    ($this->asShopper)()->postJson($this->url, ['score' => 5, 'comment' => '   '])
        ->assertCreated()->assertJsonPath('data.comment', null);
});

it('rejects an out-of-range score and an over-long comment', function () {
    ($this->asShopper)()->postJson($this->url, ['score' => 0])->assertUnprocessable()->assertJsonValidationErrors('score');
    ($this->asShopper)()->postJson($this->url, ['score' => 6])->assertUnprocessable()->assertJsonValidationErrors('score');
    ($this->asShopper)()->postJson($this->url, [])->assertUnprocessable()->assertJsonValidationErrors('score');
    ($this->asShopper)()->postJson($this->url, ['score' => 4, 'comment' => str_repeat('a', 1001)])
        ->assertUnprocessable()->assertJsonValidationErrors('comment');
    ($this->asShopper)()->postJson($this->url, ['score' => 4, 'comment' => str_repeat('a', 1000)])->assertCreated();
});

it('refuses a booking that is not completed', function () {
    $this->booking->update(['status' => BookingStatus::Active, 'completed_at' => null]);

    ($this->asShopper)()->postJson($this->url, ['score' => 4])
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'RATING_BOOKING_INCOMPLETE');
});

it('refuses a second rating for the same booking, so a retry never posts twice', function () {
    ($this->asShopper)()->postJson($this->url, ['score' => 4])->assertCreated();

    ($this->asShopper)()->postJson($this->url, ['score' => 2])
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'RATING_ALREADY_EXISTS');
    expect($this->booking->rating()->count())->toBe(1)->and($this->booking->rating->score)->toBe(4);
});

it('keeps another shopper and the store owner out of the rating', function () {
    $other = User::factory()->shopper()->create();
    $other->shopperProfile()->create();
    ($this->asShopper)()->postJson($this->url, ['score' => 4])->assertCreated();
    $this->app['auth']->forgetGuards();

    $this->withToken(bookingActor($other))->postJson($this->url, ['score' => 1])->assertNotFound();
    $this->withToken(bookingActor($other))->patchJson($this->url, ['score' => 1])->assertNotFound();
    $this->withToken(bookingActor($other))->getJson("/api/v1/bookings/{$this->booking->id}")->assertNotFound();
    $this->withToken(bookingActor($this->store->owner->user))->postJson($this->url, ['score' => 1])->assertForbidden();
    $this->withToken(bookingActor($this->store->owner->user))->patchJson($this->url, ['score' => 1])->assertForbidden();
    expect($this->booking->rating->fresh()->score)->toBe(4);
});

it('edits a rating inside the window', function () {
    ($this->asShopper)()->postJson($this->url, ['score' => 4, 'comment' => 'Good'])->assertCreated();
    $this->travel(1)->days();

    ($this->asShopper)()->patchJson($this->url, ['score' => 5, 'comment' => 'Even better'])
        ->assertOk()
        ->assertJsonPath('data.score', 5)
        ->assertJsonPath('data.comment', 'Even better')
        ->assertJsonPath('data.updated_at', now()->toIso8601String())
        ->assertJsonPath('data.shopper.first_name', 'Maria');
    ($this->asShopper)()->patchJson($this->url, ['score' => 9])->assertUnprocessable()->assertJsonValidationErrors('score');
});

it('makes the rating final once the edit window closes', function () {
    ($this->asShopper)()->postJson($this->url, ['score' => 4])->assertCreated();
    $this->travel(8)->days();

    ($this->asShopper)()->patchJson($this->url, ['score' => 1])
        ->assertStatus(409)->assertJsonPath('errors.domain.0', 'RATING_EDIT_WINDOW_EXPIRED');
    expect($this->booking->rating->fresh()->score)->toBe(4);
});

it('answers an edit with no rating with a domain code', function () {
    ($this->asShopper)()->patchJson($this->url, ['score' => 4])
        ->assertNotFound()->assertJsonPath('errors.domain.0', 'RATING_NOT_FOUND');
});

it('returns the shopper their own rating on the booking, and never to the store', function () {
    $show = "/api/v1/bookings/{$this->booking->id}";
    ($this->asShopper)()->getJson($show)->assertOk()->assertJsonPath('data.rating', null);

    ($this->asShopper)()->postJson($this->url, ['score' => 3, 'comment' => 'Okay'])->assertCreated();

    ($this->asShopper)()->getJson($show)->assertOk()
        ->assertJsonPath('data.rating.score', 3)
        ->assertJsonPath('data.rating.comment', 'Okay')
        ->assertJsonPath('data.rating.shopper.last_initial', 'S.')
        ->assertJsonStructure(['data' => ['rating' => ['editable_until', 'created_at', 'updated_at']]]);
    $this->app['auth']->forgetGuards();
    $this->withToken(bookingActor($this->store->owner->user))->getJson("/api/v1/store-owner/bookings/{$this->booking->id}")
        ->assertOk()->assertJsonMissingPath('data.rating');
});

it('tells the shopper the name a store sees before they post', function () {
    ($this->asShopper)()->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.shopper_profile.display_name', 'Maria S.');
});
