<?php

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\DeferredCodStatus;
use App\Enums\ParcelStatus;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\Store;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('derives overdue Deferred COD and permits exact-once defaulting followed by late recovery', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id, 'status' => ParcelStatus::Received,
        'is_cod' => true, 'cod_amount' => '500.00', 'received_at' => now()->subDays(8),
    ]);
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id, 'cod_amount' => '500.00', 'max_coverage' => '500.00',
        'status' => DeferredCodStatus::PaidByStore, 'requested_at' => now()->subDays(9),
        'accepted_at' => now()->subDays(9), 'paid_by_store_at' => now()->subDays(8),
        'reimbursement_due_at' => now()->subDay(),
    ]);
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->getJson('/api/v1/store-owner/deferred-cod')
        ->assertOk()->assertJsonPath('data.0.is_overdue', true);
    $this->withToken($token)->getJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod")
        ->assertOk()->assertJsonPath('data.reimbursement_due_at', $record->reimbursement_due_at->toIso8601String());

    foreach (range(1, 2) as $attempt) {
        $this->withToken($token)->withHeader('Idempotency-Key', 'cod-default')
            ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/mark-defaulted", ['reason' => 'Seven-day deadline elapsed'])
            ->assertOk()->assertJsonPath('data.status', 'defaulted');
    }
    expect($record->fresh()->default_reason)->toBe('Seven-day deadline elapsed');

    $this->withToken($token)->withHeader('Idempotency-Key', 'cod-late-recovery')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", [
            'payment_method' => 'cash',
        ])->assertOk()->assertJsonPath('data.status', 'reimbursed');
});

it('sets the reimbursement deadline when a store marks COD paid and rejects premature default', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id, 'booking_type' => BookingType::OnDemand,
        'status' => BookingStatus::Active, 'payment_workflow_version' => 2,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id, 'status' => ParcelStatus::Pending,
        'is_cod' => true, 'cod_amount' => '300.00',
    ]);
    DeferredCodRecord::create([
        'parcel_id' => $parcel->id, 'cod_amount' => '300.00', 'max_coverage' => '500.00',
        'status' => DeferredCodStatus::Pending, 'requested_at' => now(), 'accepted_at' => now(),
    ]);
    $token = bookingActor($store->owner->user);

    $paid = $this->withToken($token)->withHeader('Idempotency-Key', 'cod-paid-deadline')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/mark-paid")
        ->assertOk();
    expect($paid->json('data.is_overdue'))->toBeFalse()
        ->and($paid->json('data.reimbursement_due_at'))->not->toBeNull();

    $this->withToken($token)->withHeader('Idempotency-Key', 'cod-too-early')
        ->postJson("/api/v1/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/mark-defaulted", ['reason' => 'Too soon'])
        ->assertConflict();
});

it('preserves Deferred COD filters when following pagination links', function () {
    $store = Store::factory()->create();
    $overdueRecords = collect(range(1, 2))->map(function () use ($store): DeferredCodRecord {
        $booking = Booking::factory()->create([
            'store_id' => $store->id,
            'booking_type' => BookingType::OnDemand,
            'status' => BookingStatus::Active,
        ]);
        $parcel = Parcel::factory()->create(['booking_id' => $booking->id]);

        return DeferredCodRecord::create([
            'parcel_id' => $parcel->id,
            'cod_amount' => '500.00',
            'max_coverage' => '500.00',
            'status' => DeferredCodStatus::PaidByStore,
            'requested_at' => now()->subDays(9),
            'accepted_at' => now()->subDays(9),
            'paid_by_store_at' => now()->subDays(8),
            'reimbursement_due_at' => now()->subDay(),
        ]);
    });
    $token = bookingActor($store->owner->user);

    $firstPage = $this->withToken($token)
        ->getJson('/api/v1/store-owner/deferred-cod?status=paid_by_store&overdue=1&per_page=1')
        ->assertOk()
        ->assertJsonCount(1, 'data');
    $next = $firstPage->json('links.next');

    expect($next)->toContain('status=paid_by_store')
        ->toContain('overdue=1')
        ->toContain('per_page=1');

    $nextPath = parse_url($next, PHP_URL_PATH).'?'.parse_url($next, PHP_URL_QUERY);
    $this->withToken($token)->getJson($nextPath)
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $overdueRecords->first()->id)
        ->assertJsonPath('data.0.status', 'paid_by_store')
        ->assertJsonPath('data.0.is_overdue', true);
});

it('removes deprecated aliases and exposes separate liveness and readiness checks', function () {
    $this->postJson('/api/v1/auth/register')->assertNotFound();
    $this->getJson('/api/v1/user')->assertNotFound();
    $this->deleteJson('/api/v1/me')->assertStatus(405);
    $this->postJson('/api/v1/me/devices')->assertNotFound();
    $this->getJson('/api/v1/health')->assertOk()->assertJson(['status' => 'ok']);
    $this->getJson('/api/v1/readiness')->assertOk()->assertExactJson(['status' => 'ready']);

    $route = collect(app('router')->getRoutes()->getRoutes())
        ->first(fn ($route): bool => $route->uri() === 'api/v1/readiness' && in_array('GET', $route->methods(), true));
    expect($route)->not->toBeNull()
        ->and($route->gatherMiddleware())->toContain('throttle:60,1');
});

it('reports selected but unconfigured cloudinary private files as not ready without writing a probe', function () {
    config()->set('private-files.driver', 'cloudinary');
    config()->set('private-files.cloudinary.cloud_name', '');
    config()->set('private-files.cloudinary.api_key', '');
    config()->set('private-files.cloudinary.api_secret', '');
    Storage::shouldReceive('disk')->never();

    $this->getJson('/api/v1/readiness')
        ->assertStatus(503)
        ->assertExactJson(['status' => 'not_ready']);
});
