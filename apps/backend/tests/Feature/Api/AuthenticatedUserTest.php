<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('rejects unauthenticated requests for the current user', function () {
    $this->getJson('/api/v1/me')
        ->assertUnauthorized();
});

// A browser or bot sends no JSON Accept header; that used to try route('login') and become a 500.
it('answers 401 JSON, not a login redirect, when a signed-out request does not ask for JSON', function () {
    $this->get('/api/v1/me')
        ->assertUnauthorized()
        ->assertJson(['message' => 'Unauthenticated.']);
});

it('returns the current user through an API resource for a bearer token', function () {
    $user = User::factory()->create();
    $token = $user->createToken('pest-device')->plainTextToken;

    $this->withToken($token)
        ->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.id', $user->id)
        ->assertJsonPath('data.email', $user->email)
        ->assertJsonMissingPath('data.password')
        ->assertJsonMissingPath('data.remember_token');
});
