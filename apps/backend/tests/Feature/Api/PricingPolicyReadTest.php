<?php

use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('seeds version one of the pricing policy with the launch values', function () {
    $policy = PricingPolicy::current();

    expect($policy->version)->toBe(1)
        ->and($policy->only(['small_fee_min', 'small_fee_max', 'small_fee_default', 'medium_fee_min', 'medium_fee_max', 'medium_fee_default']))
        ->toBe(['small_fee_min' => '20.00', 'small_fee_max' => '40.00', 'small_fee_default' => '20.00', 'medium_fee_min' => '30.00', 'medium_fee_max' => '60.00', 'medium_fee_default' => '30.00'])
        ->and($policy->only(['conversion_rate_min', 'conversion_rate_max', 'conversion_rate_default', 'deferred_premium_rate_min', 'deferred_premium_rate_max', 'deferred_premium_rate_default']))
        ->toBe(['conversion_rate_min' => '2.00', 'conversion_rate_max' => '5.00', 'conversion_rate_default' => '2.00', 'deferred_premium_rate_min' => '0.00', 'deferred_premium_rate_max' => '5.00', 'deferred_premium_rate_default' => '3.00'])
        ->and($policy->welcome_credits)->toBe(5)
        ->and($policy->actor_user_id)->toBeNull();
});

it('keeps pricing policy versions append-only', function () {
    $policy = PricingPolicy::current();

    expect(fn () => $policy->update(['small_fee_min' => '1.00']))->toThrow(LogicException::class)
        ->and(fn () => $policy->delete())->toThrow(LogicException::class);
});

it('treats the highest version as the policy in force', function () {
    PricingPolicy::factory()->create(['small_fee_min' => '22.00', 'small_fee_default' => '22.00']);

    expect(PricingPolicy::current()->version)->toBe(2)
        ->and(PricingPolicy::current()->small_fee_min)->toBe('22.00');
});

it('lets a store owner read the ranges without administrator metadata', function () {
    $store = Store::factory()->create();

    $response = $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/pricing-policy')
        ->assertOk()
        ->assertJsonPath('data.version', 1)
        ->assertJsonPath('data.small_fee_min', '20.00')
        ->assertJsonPath('data.conversion_rate_default', '2.00');

    expect($response->json('data'))->not->toHaveKeys(['reason', 'actor_user_id', 'welcome_credits', 'stores_adjusted']);
});

it('refuses the store owner pricing policy to shoppers and guests', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    $this->getJson('/api/v1/pricing-policy')->assertUnauthorized();
    $this->withToken(bookingActor($shopper))->getJson('/api/v1/pricing-policy')->assertForbidden();
});

it('lets an administrator read the current policy and its version history', function () {
    PricingPolicy::factory()->create(['reason' => 'Raise the small minimum']);
    $token = adminToken(administrator());

    $this->withToken($token)->getJson('/api/v1/admin/pricing-policy')
        ->assertOk()
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.reason', 'Raise the small minimum')
        ->assertJsonPath('data.welcome_credits', 5)
        ->assertJsonPath('data.stores_adjusted', 0);

    $this->withToken($token)->getJson('/api/v1/admin/pricing-policy/versions')
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.version', 2)
        ->assertJsonPath('data.1.version', 1);
});

it('refuses the administrator pricing policy endpoints to other roles', function () {
    $store = Store::factory()->create();

    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/admin/pricing-policy')->assertForbidden();
    $this->withToken(bookingActor($store->owner->user))->getJson('/api/v1/admin/pricing-policy/versions')->assertForbidden();
});
