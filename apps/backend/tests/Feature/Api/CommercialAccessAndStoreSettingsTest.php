<?php

use App\Enums\CreditLedgerEntryType;
use App\Models\CreditPlan;
use App\Models\PaymentReference;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('uses reservation-aware parcel credits across discovery booking acceptance and receipt', function () {
    Storage::fake('local');
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $store = Store::factory()->create();
    $store->creditLedgerEntries()->delete();

    $this->withToken(bookingActor($shopper))
        ->getJson("/api/v1/stores/{$store->id}/availability?payment_method=cash&booking_type=walk_in")
        ->assertOk()->assertJsonFragment(['parcel_credits_exhausted']);

    $payload = bookingPayload($store, 'walk_in');
    $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'credits-empty')
        ->postJson('/api/v1/bookings', $payload)
        ->assertUnprocessable()->assertJsonPath('errors.domain.0', 'PARCEL_CREDITS_EXHAUSTED');

    StoreCreditLedgerEntry::create([
        'store_id' => $store->id,
        'actor_user_id' => $store->owner->user_id,
        'entry_type' => CreditLedgerEntryType::AdjustmentCredit,
        'delta' => 1,
        'source_key' => "test-credit:{$store->id}",
        'occurred_at' => now(),
    ]);

    $created = $this->withToken(bookingActor($shopper))->withHeader('Idempotency-Key', 'last-credit')
        ->postJson('/api/v1/bookings', $payload)->assertCreated();
    $bookingId = $created->json('data.id');
    $parcelId = $created->json('data.parcels.0.id');
    $bookingQr = $this->withToken(bookingActor($shopper))->getJson("/api/v1/bookings/{$bookingId}/booking-qr")
        ->assertOk()->json('data.booking_qr');

    $this->withToken(bookingActor($shopper))
        ->getJson("/api/v1/stores/{$store->id}/availability?payment_method=cash&booking_type=walk_in")
        ->assertOk()->assertJsonPath('data.is_bookable', true);

    $ownerToken = bookingActor($store->owner->user);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'last-credit-accept')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/accept", ['booking_qr' => $bookingQr])
        ->assertOk()->assertJsonPath('data.status', 'payment_required');
    $this->withToken($ownerToken)
        ->getJson("/api/v1/stores/{$store->id}/availability?payment_method=cash&booking_type=walk_in")
        ->assertOk()->assertJsonFragment(['parcel_credits_exhausted']);
    $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'last-credit-cash-confirm')
        ->postJson("/api/v1/store-owner/bookings/{$bookingId}/cash-confirmations")
        ->assertOk()->assertJsonPath('data.status', 'active');
    $photo = UploadedFile::fake()->image('receipt.jpg', 640, 480);
    foreach (range(1, 2) as $attempt) {
        $this->withToken($ownerToken)->withHeader('Idempotency-Key', 'receive-final-credit')
            ->post("/api/v1/store-owner/bookings/{$bookingId}/parcels/{$parcelId}/receive", [
                'receipt_photo' => $photo,
            ], ['Accept' => 'application/json'])->assertOk();
    }

    expect($store->creditLedgerEntries()->where('entry_type', CreditLedgerEntryType::ParcelDebit)->count())->toBe(1)
        ->and((int) $store->creditLedgerEntries()->sum('delta'))->toBe(0)
        ->and(PaymentReference::where('booking_id', $bookingId)->where('status', 'confirmed')->count())->toBe(1);
});

it('lets an approved owner manage only safe profile fields and replace all settings atomically', function () {
    $store = Store::factory()->create(['name' => 'Old Name', 'description' => 'Old']);
    $token = bookingActor($store->owner->user);

    $this->withToken($token)->patchJson('/api/v1/store-owner/store', [
        'name' => 'New Name',
        'description' => 'New description',
        'address' => 'Attempted sensitive change',
    ])->assertUnprocessable()->assertJsonValidationErrors('address');

    $this->withToken($token)->patchJson('/api/v1/store-owner/store', [
        'name' => 'New Name',
        'description' => 'New description',
    ])->assertOk()->assertJsonPath('data.name', 'New Name');

    $hours = collect(range(1, 7))->map(fn (int $weekday): array => [
        'weekday' => $weekday,
        'is_closed' => $weekday === 7,
        'opens_at' => $weekday === 7 ? null : '08:00',
        'closes_at' => $weekday === 7 ? null : '18:00',
    ])->all();

    $this->withToken($token)->patchJson('/api/v1/store-owner/store/settings', [
        'small_parcel_fee' => '35.00',
        'medium_parcel_fee' => '45.00',
        'max_parcel_capacity' => 8,
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '750.00',
        'deferred_cod_premium_rate' => '1.50',
        'digital_cod_prefunding_enabled' => false,
        'cod_conversion_enabled' => false,
        'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00',
        'mixed_cod_funding_enabled' => false,
        'operating_hours' => $hours,
        'payment_methods' => [
            ['method' => 'cash', 'is_enabled' => true],
            ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567', 'instructions' => 'Send before pickup'],
            ['method' => 'maya', 'is_enabled' => false],
        ],
    ])->assertOk()
        ->assertJsonPath('data.small_parcel_fee', '35.00')
        ->assertJsonPath('data.medium_parcel_fee', '45.00')
        ->assertJsonPath('data.deferred_cod_premium_rate', '1.50')
        ->assertJsonCount(7, 'data.operating_hours')
        ->assertJsonPath('data.payment_methods.1.account_identifier', '09171234567');

    expect($store->fresh()->address)->not->toBe('Attempted sensitive change')
        ->and($store->settings()->first()->deferred_cod_premium_rate)->toBe('1.50')
        ->and($store->operatingHours()->count())->toBe(7)
        ->and($store->paymentMethods()->where('method', 'gcash')->first()->getRawOriginal('account_identifier'))->not->toBe('09171234567');
});

it('rejects oversized parcel fees with validation errors', function (string $field): void {
    $store = Store::factory()->create();
    $payload = [
        'small_parcel_fee' => '35.00',
        'medium_parcel_fee' => '45.00',
        'max_parcel_capacity' => 8,
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '750.00',
        'deferred_cod_premium_rate' => '1.50',
        'digital_cod_prefunding_enabled' => false,
        'cod_conversion_enabled' => false,
        'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00',
        'mixed_cod_funding_enabled' => false,
        'operating_hours' => collect(range(1, 7))->map(fn (int $weekday): array => [
            'weekday' => $weekday,
            'is_closed' => $weekday === 7,
            'opens_at' => $weekday === 7 ? null : '08:00',
            'closes_at' => $weekday === 7 ? null : '18:00',
        ])->all(),
        'payment_methods' => [
            ['method' => 'cash', 'is_enabled' => true],
            ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567'],
            ['method' => 'maya', 'is_enabled' => false],
        ],
    ];
    $payload[$field] = '999999999999999999999999';

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'small parcel fee' => 'small_parcel_fee',
    'medium parcel fee' => 'medium_parcel_fee',
]);

it('bounds the deferred COD premium and refuses one without the facility it prices', function (array $overrides): void {
    $store = Store::factory()->create();
    $payload = [
        'small_parcel_fee' => '35.00',
        'medium_parcel_fee' => '45.00',
        'max_parcel_capacity' => 8,
        'deferred_cod_enabled' => true,
        'max_deferred_cod_amount' => '750.00',
        'deferred_cod_premium_rate' => '1.50',
        'digital_cod_prefunding_enabled' => false,
        'cod_conversion_enabled' => false,
        'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00',
        'mixed_cod_funding_enabled' => false,
        'operating_hours' => collect(range(1, 7))->map(fn (int $weekday): array => [
            'weekday' => $weekday,
            'is_closed' => $weekday === 7,
            'opens_at' => $weekday === 7 ? null : '08:00',
            'closes_at' => $weekday === 7 ? null : '18:00',
        ])->all(),
        'payment_methods' => [
            ['method' => 'cash', 'is_enabled' => true],
            ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09171234567'],
            ['method' => 'maya', 'is_enabled' => false],
        ],
        ...$overrides,
    ];

    $this->withToken(bookingActor($store->owner->user))
        ->patchJson('/api/v1/store-owner/store/settings', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('deferred_cod_premium_rate');
})->with([
    'above the policy maximum' => [['deferred_cod_premium_rate' => '5.01']],
    'priced while deferred COD is disabled' => [['deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '1.50']],
]);

it('takes only GCash and Maya as e-wallets, with cash always present', function (): void {
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'maya', 'is_enabled' => true, 'account_identifier' => '09181234567']);
    $payload = fn (array $methods): array => [
        'small_parcel_fee' => '35.00', 'medium_parcel_fee' => '45.00', 'max_parcel_capacity' => 8,
        'deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '0.00',
        'digital_cod_prefunding_enabled' => false, 'cod_conversion_enabled' => false, 'cod_conversion_rate' => '0.00',
        'max_digital_cod_amount' => '0.00', 'mixed_cod_funding_enabled' => false,
        'operating_hours' => collect(range(1, 7))->map(fn (int $weekday): array => ['weekday' => $weekday, 'is_closed' => false, 'opens_at' => '08:00', 'closes_at' => '18:00'])->all(),
        'payment_methods' => $methods,
    ];
    $patch = fn (array $methods) => $this->withToken(bookingActor($store->owner->user))->patchJson('/api/v1/store-owner/store/settings', $payload($methods));

    $patch([['method' => 'cash', 'is_enabled' => true], ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09191234567']])
        ->assertOk()
        ->assertJsonCount(2, 'data.payment_methods')
        ->assertJsonPath('data.payment_methods.1.method', 'gcash');
    expect($store->paymentMethods()->pluck('method')->map->value->sort()->values()->all())->toBe(['cash', 'gcash']);

    $patch([['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '09191234567']])
        ->assertUnprocessable()->assertJsonValidationErrors('payment_methods');
    $patch([['method' => 'cash', 'is_enabled' => true], ['method' => 'maya', 'is_enabled' => true]])
        ->assertUnprocessable()->assertJsonValidationErrors('payment_methods.1.account_identifier');
    foreach (['shopeepay', 'grabpay', 'gotyme', 'coins_ph'] as $dropped) {
        $patch([['method' => 'cash', 'is_enabled' => true], ['method' => $dropped, 'is_enabled' => true, 'account_identifier' => '09191234567']])
            ->assertUnprocessable()->assertJsonValidationErrors('payment_methods.1.method');
    }
    $patch([['method' => 'cash', 'is_enabled' => true], ['method' => 'paypal', 'is_enabled' => false]])
        ->assertUnprocessable()->assertJsonValidationErrors('payment_methods.1.method');
});

it('exposes owner credit status plans purchases and immutable ledger history without granting pending credits', function () {
    config(['services.paymongo.secret_key' => 'sk_test_fake']);
    Http::preventStrayRequests();
    Http::fake(['api.paymongo.com/v1/checkout_sessions' => Http::response(['data' => ['id' => 'cs_ledger', 'attributes' => ['checkout_url' => 'https://checkout.paymongo.com/cs_ledger']]])]);
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['parcel_credits' => 20, 'price' => '199.00', 'is_active' => true]);
    $token = bookingActor($store->owner->user);
    $before = (int) $store->creditLedgerEntries()->sum('delta');

    $this->withToken($token)->getJson('/api/v1/store-owner/access-status')
        ->assertOk()->assertJsonPath('data.credit_balance', $before);
    $this->withToken($token)->getJson('/api/v1/credit-plans')
        ->assertOk()->assertJsonPath('data.0.id', $plan->id);

    $purchase = $this->withToken($token)->withHeader('Idempotency-Key', 'credit-purchase-1')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()->assertJsonPath('data.status', 'pending');

    $this->withToken($token)->withHeader('Idempotency-Key', 'credit-purchase-1')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()->assertJsonPath('data.id', $purchase->json('data.id'));

    $this->withToken($token)->getJson('/api/v1/store-owner/credit-purchases')
        ->assertOk()->assertJsonStructure(['data', 'links', 'meta']);
    $this->withToken($token)->getJson('/api/v1/store-owner/credit-ledger')
        ->assertOk()->assertJsonStructure(['data', 'links', 'meta']);

    expect((int) $store->creditLedgerEntries()->sum('delta'))->toBe($before);
});

it('validates credit purchase and ledger pagination bounds', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);

    foreach (['/api/v1/store-owner/credit-purchases', '/api/v1/store-owner/credit-ledger'] as $endpoint) {
        $this->withToken($token)->getJson($endpoint)
            ->assertOk()->assertJsonPath('meta.per_page', 15);
        $this->withToken($token)->getJson("{$endpoint}?per_page=1")
            ->assertOk()->assertJsonPath('meta.per_page', 1);

        foreach ([0, -1, 101] as $perPage) {
            $this->withToken($token)->getJson("{$endpoint}?per_page={$perPage}")
                ->assertUnprocessable()->assertJsonValidationErrors('per_page');
        }
    }
});
