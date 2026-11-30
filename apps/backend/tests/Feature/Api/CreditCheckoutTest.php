<?php

use App\Enums\CreditLedgerEntryType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\PaymentPurpose;
use App\Models\CreditPlan;
use App\Models\Notification;
use App\Models\PaymentReference;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    config(['services.paymongo.secret_key' => 'sk_test_fake']);
    Http::preventStrayRequests();
});

function creditCheckoutSession(string $id = 'cs_test', string $status = 'active', array $payments = []): array
{
    return ['data' => ['id' => $id, 'attributes' => ['status' => $status, 'checkout_url' => "https://checkout.paymongo.com/{$id}", 'payments' => $payments]]];
}

function creditCheckoutPaid(int $amount, string $source = 'gcash'): array
{
    return ['id' => 'pay_test', 'type' => 'payment', 'attributes' => ['status' => 'paid', 'amount' => $amount, 'source' => ['type' => $source]]];
}

function creditCheckoutPurchase(Store $store, string $sessionId): StoreCreditPurchase
{
    return StoreCreditPurchase::factory()->create([
        'store_id' => $store->id, 'parcel_credits' => 35, 'amount' => '245.00',
        'status' => CreditPurchaseStatus::Pending, 'checkout_session_id' => $sessionId,
        'checkout_url' => "https://checkout.paymongo.com/{$sessionId}",
    ]);
}

function creditCheckoutBalance(Store $store): int
{
    return (int) $store->creditLedgerEntries()->sum('delta');
}

it('starts a GCash and Maya checkout for the plan and replays it without a second session', function () {
    Http::fake(['api.paymongo.com/v1/checkout_sessions' => Http::response(creditCheckoutSession())]);
    $store = Store::factory()->create();
    $owner = $store->owner->user;
    $plan = CreditPlan::factory()->create(['parcel_credits' => 35, 'price' => '245.00', 'is_active' => true]);
    $token = bookingActor($owner);
    $before = creditCheckoutBalance($store);

    $first = $this->withToken($token)->withHeader('Idempotency-Key', 'top-up-1')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.checkout_url', 'https://checkout.paymongo.com/cs_test')
        ->assertJsonPath('data.payment', null);
    $this->withToken($token)->withHeader('Idempotency-Key', 'top-up-1')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()->assertJsonPath('data.id', $first->json('data.id'));

    $purchaseId = $first->json('data.id');
    Http::assertSentCount(1);
    Http::assertSent(function (Request $request) use ($owner, $purchaseId): bool {
        $attributes = $request['data']['attributes'];

        return $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Basic '.base64_encode('sk_test_fake:'))
            && $attributes['line_items'][0]['amount'] === 24500
            && $attributes['payment_method_types'] === ['gcash', 'paymaya']
            && $attributes['billing']['email'] === $owner->email
            && $attributes['metadata']['purchase_id'] === (string) $purchaseId
            && $attributes['success_url'] === route('credit-purchases.return', ['purchase' => $purchaseId]);
    });
    expect(creditCheckoutBalance($store))->toBe($before);
});

it('refuses a live key, so no real money can move', function () {
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['is_active' => true]);
    config(['services.paymongo.secret_key' => 'sk_live_fake']);
    Http::fake();

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'live-key')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertStatus(503)->assertJsonPath('errors.domain.0', 'CREDIT_CHECKOUT_UNAVAILABLE');
    expect($store->creditPurchases()->count())->toBe(0);
    Http::assertNothingSent();
});

it('refuses to start a checkout without a key and fails the purchase when PayMongo is down', function () {
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['is_active' => true]);
    $token = bookingActor($store->owner->user);

    config(['services.paymongo.secret_key' => null]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'no-key')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertStatus(503)->assertJsonPath('errors.domain.0', 'CREDIT_CHECKOUT_UNAVAILABLE');
    expect($store->creditPurchases()->count())->toBe(0);

    config(['services.paymongo.secret_key' => 'sk_test_fake']);
    Http::fake(['api.paymongo.com/*' => Http::response(['errors' => [['code' => 'server_error']]], 500)]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'paymongo-down')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertStatus(503);
    expect($store->creditPurchases()->sole()->status)->toBe(CreditPurchaseStatus::Failed);
});

it('confirms a paid checkout once and records the wallet PayMongo reports', function () {
    $store = Store::factory()->create();
    $purchase = creditCheckoutPurchase($store, 'cs_paid');
    Http::fake(['api.paymongo.com/v1/checkout_sessions/cs_paid' => Http::response(creditCheckoutSession('cs_paid', 'active', [creditCheckoutPaid(24500, 'paymaya')]))]);
    $token = bookingActor($store->owner->user);
    $before = creditCheckoutBalance($store);

    foreach (range(1, 2) as $check) {
        $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$purchase->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.checkout_url', null)
            ->assertJsonPath('data.payment.payment_method', 'maya')
            ->assertJsonPath('data.payment.external_reference', 'pay_test');
    }

    expect(creditCheckoutBalance($store))->toBe($before + 35)
        ->and($store->creditLedgerEntries()->where('source_key', "credit-purchase:{$purchase->id}")->count())->toBe(1)
        ->and(Notification::query()->where('recipient_user_id', $store->owner->user->id)->where('type', 'credit_purchase.confirmed')->count())->toBe(1);
});

it('keeps an unpaid, mismatched or unreachable checkout waiting without credits', function () {
    $store = Store::factory()->create();
    $purchase = creditCheckoutPurchase($store, 'cs_wait');
    Http::fake(['api.paymongo.com/v1/checkout_sessions/cs_wait' => Http::sequence()
        ->push(creditCheckoutSession('cs_wait'))
        ->push(creditCheckoutSession('cs_wait', 'active', [creditCheckoutPaid(100)]))
        ->pushStatus(500)]);
    $token = bookingActor($store->owner->user);
    $before = creditCheckoutBalance($store);

    foreach (range(1, 3) as $check) {
        $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$purchase->id}")
            ->assertOk()->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.checkout_url', 'https://checkout.paymongo.com/cs_wait');
    }
    expect(creditCheckoutBalance($store))->toBe($before);
});

it('cancels a waiting checkout but never a paid or in-progress one', function () {
    $store = Store::factory()->create();
    $waiting = creditCheckoutPurchase($store, 'cs_open');
    $paid = creditCheckoutPurchase($store, 'cs_done');
    $busy = creditCheckoutPurchase($store, 'cs_busy');
    Http::fake([
        'api.paymongo.com/v1/checkout_sessions/cs_open/expire' => Http::response(creditCheckoutSession('cs_open', 'expired')),
        'api.paymongo.com/v1/checkout_sessions/cs_open' => Http::sequence()->push(creditCheckoutSession('cs_open'))->push(creditCheckoutSession('cs_open', 'expired')),
        'api.paymongo.com/v1/checkout_sessions/cs_done' => Http::response(creditCheckoutSession('cs_done', 'active', [creditCheckoutPaid(24500)])),
        'api.paymongo.com/v1/checkout_sessions/cs_busy/expire' => Http::response(['errors' => [['code' => 'resource_processing_state']]], 400),
        'api.paymongo.com/v1/checkout_sessions/cs_busy' => Http::response(creditCheckoutSession('cs_busy')),
    ]);
    $token = bookingActor($store->owner->user);
    $before = creditCheckoutBalance($store);

    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$waiting->id}/cancel")
        ->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.checkout_url', null);
    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$paid->id}/cancel")
        ->assertOk()->assertJsonPath('data.status', 'confirmed');
    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$busy->id}/cancel")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PAYMENT_IN_PROGRESS');

    Http::assertNotSent(fn (Request $request): bool => str_ends_with($request->url(), 'cs_done/expire'));
    expect($busy->fresh()->status)->toBe(CreditPurchaseStatus::Pending)
        ->and(creditCheckoutBalance($store))->toBe($before + 35);
});

it('still credits a payment that lands on a failed or cancelled purchase', function () {
    $store = Store::factory()->create();
    $failed = creditCheckoutPurchase($store, 'cs_late');
    $failed->update(['status' => CreditPurchaseStatus::Failed]);
    Http::fake(['api.paymongo.com/v1/checkout_sessions/cs_late' => Http::response(creditCheckoutSession('cs_late', 'active', [creditCheckoutPaid(24500)]))]);
    $before = creditCheckoutBalance($store);

    $this->withToken(bookingActor($store->owner->user))->getJson("/api/v1/store-owner/credit-purchases/{$failed->id}")
        ->assertOk()->assertJsonPath('data.status', 'confirmed');
    expect(creditCheckoutBalance($store))->toBe($before + 35);
});

it('validates a top-up request and refuses to cancel one still starting', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $inactive = CreditPlan::factory()->create(['is_active' => false]);

    $this->withToken($token)->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $inactive->id])
        ->assertUnprocessable()->assertJsonValidationErrors(['Idempotency-Key', 'credit_plan_id']);
    $this->withToken($token)->withHeader('Idempotency-Key', 'with-pin')
        ->postJson('/api/v1/store-owner/credit-purchases', ['pin' => '1234'])
        ->assertUnprocessable()->assertJsonValidationErrors(['credit_plan_id', 'pin']);

    $starting = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending]);
    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$starting->id}/cancel")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_INVALID_TRANSITION');
    Http::assertNothingSent();
});

it('keeps a top-up visible only to its own store', function () {
    $purchase = creditCheckoutPurchase(Store::factory()->create(), 'cs_mine');
    $stranger = bookingActor(Store::factory()->create()->owner->user);

    $this->withToken($stranger)->getJson("/api/v1/store-owner/credit-purchases/{$purchase->id}")->assertNotFound();
    $this->withToken($stranger)->postJson("/api/v1/store-owner/credit-purchases/{$purchase->id}/cancel")->assertNotFound();
    Http::assertNothingSent();
});

it('tells the app whether checkout is open and whether it is a test', function () {
    $token = bookingActor(Store::factory()->create()->owner->user);

    foreach ([['sk_test_fake', true, true], ['sk_live_fake', false, false], [null, false, false]] as [$key, $available, $test]) {
        config(['services.paymongo.secret_key' => $key]);
        $this->withToken($token)->getJson('/api/v1/store-owner/access-status')->assertOk()
            ->assertJsonPath('data.credit_checkout_available', $available)
            ->assertJsonPath('data.credit_checkout_test_mode', $test);
    }
});

it('hands the purchase back to the app after checkout', function () {
    $this->get('/credit-purchases/42/return')
        ->assertOk()
        ->assertSee('abotsari://credits/purchases/42', false)
        ->assertHeader('Cache-Control', 'no-store, private');
});

it('refuses a second top-up while one is waiting, and names the open one', function () {
    Http::fake([
        'api.paymongo.com/v1/checkout_sessions' => Http::sequence()->push(creditCheckoutSession('cs_first'))->push(creditCheckoutSession('cs_second')),
        'api.paymongo.com/v1/checkout_sessions/cs_first/expire' => Http::response(creditCheckoutSession('cs_first', 'expired')),
        'api.paymongo.com/v1/checkout_sessions/cs_first' => Http::sequence()->push(creditCheckoutSession('cs_first'))->push(creditCheckoutSession('cs_first', 'expired')),
    ]);
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['name' => 'Suki', 'is_active' => true]);
    $token = bookingActor($store->owner->user);
    $start = fn (string $key) => $this->withToken($token)->withHeader('Idempotency-Key', $key)
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id]);

    $first = $start('first')->assertCreated()->json('data.id');
    $start('second')->assertConflict()
        ->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_OPEN')
        ->assertJsonPath('message', "Suki #{$first} is still waiting for payment. Finish or cancel it first.");
    $start('first')->assertCreated()->assertJsonPath('data.id', $first);
    expect($store->creditPurchases()->count())->toBe(1);

    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$first}/cancel")->assertOk()->assertJsonPath('data.status', 'cancelled');
    $start('third')->assertCreated()->assertJsonPath('data.checkout_url', 'https://checkout.paymongo.com/cs_second');
});

it('lets each store open its own top-up', function () {
    Http::fake(['api.paymongo.com/v1/checkout_sessions' => Http::response(creditCheckoutSession('cs_mine'))]);
    creditCheckoutPurchase(Store::factory()->create(), 'cs_theirs');
    $store = Store::factory()->create();
    $plan = CreditPlan::factory()->create(['is_active' => true]);

    $this->withToken(bookingActor($store->owner->user))->withHeader('Idempotency-Key', 'mine')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()->assertJsonPath('data.status', 'pending');
});

it('fails a top-up whose checkout never started, so it no longer blocks the store', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $stale = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending, 'submitted_at' => now()->subMinutes(6)]);
    $fresh = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending, 'submitted_at' => now()->subMinute()]);

    $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$stale->id}")
        ->assertOk()->assertJsonPath('data.status', 'failed')->assertJsonPath('data.rejection_reason', 'Checkout could not be started.');
    $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$fresh->id}")
        ->assertOk()->assertJsonPath('data.status', 'pending');
    // A start still inside its window stays the store's open top-up.
    $plan = CreditPlan::factory()->create(['is_active' => true]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'while-starting')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_OPEN');
    Http::assertNothingSent();
});

it('keeps a legacy manual top-up waiting for an Administrator, who alone decides it', function () {
    $store = Store::factory()->create();
    $owner = $store->owner->user;
    $token = bookingActor($owner);
    // Submitted with a transfer reference before checkout existed: money may already have moved.
    $legacy = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'parcel_credits' => 12, 'status' => CreditPurchaseStatus::Pending, 'submitted_at' => now()->subDay()]);
    PaymentReference::factory()->create(['booking_id' => null, 'store_credit_purchase_id' => $legacy->id, 'purpose' => PaymentPurpose::CreditPurchase, 'submitted_by_user_id' => $owner->id]);

    $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$legacy->id}")->assertOk()->assertJsonPath('data.status', 'pending');
    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$legacy->id}/cancel")
        ->assertConflict()->assertJsonPath('message', 'This top-up is waiting for AbotSari to check your transfer.');
    $plan = CreditPlan::factory()->create(['is_active' => true]);
    $this->withToken($token)->withHeader('Idempotency-Key', 'behind-legacy')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_OPEN');
    // Only an Administrator decides it.
    $this->withToken($token)->withHeader('Idempotency-Key', 'owner-confirm')
        ->postJson("/api/v1/admin/credit-purchases/{$legacy->id}/confirm")->assertForbidden();

    $admin = adminToken(administrator());
    $before = creditCheckoutBalance($store);
    foreach (range(1, 2) as $attempt) {
        $this->withToken($admin)->withHeader('Idempotency-Key', 'confirm-legacy')
            ->postJson("/api/v1/admin/credit-purchases/{$legacy->id}/confirm")
            ->assertOk()->assertJsonPath('data.status', 'confirmed');
    }
    expect(creditCheckoutBalance($store))->toBe($before + 12);

    // Only a purchase that carries a transfer reference.
    $starting = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending]);
    $this->withToken($admin)->withHeader('Idempotency-Key', 'confirm-starting')
        ->postJson("/api/v1/admin/credit-purchases/{$starting->id}/confirm")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_INVALID_TRANSITION');
    expect(creditCheckoutBalance($store))->toBe($before + 12);

    $rejected = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending]);
    PaymentReference::factory()->create(['booking_id' => null, 'store_credit_purchase_id' => $rejected->id, 'purpose' => PaymentPurpose::CreditPurchase, 'submitted_by_user_id' => $owner->id]);
    $this->withToken($admin)->withHeader('Idempotency-Key', 'reject-legacy')
        ->postJson("/api/v1/admin/credit-purchases/{$rejected->id}/reject", ['reason' => 'Reference could not be verified'])
        ->assertOk()->assertJsonPath('data.status', 'rejected');
    expect(creditCheckoutBalance($store))->toBe($before + 12);

    // A checkout purchase is PayMongo's to decide.
    $checkout = creditCheckoutPurchase(Store::factory()->create(), 'cs_paymongo');
    $this->withToken($admin)->withHeader('Idempotency-Key', 'confirm-checkout')
        ->postJson("/api/v1/admin/credit-purchases/{$checkout->id}/confirm")
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_INVALID_TRANSITION');
    $this->withToken($admin)->withHeader('Idempotency-Key', 'reject-checkout')
        ->postJson("/api/v1/admin/credit-purchases/{$checkout->id}/reject", ['reason' => 'Reference could not be verified'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_INVALID_TRANSITION');
    Http::assertNothingSent();
});

it('tells the app when ready credits are running low', function () {
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $store->settings()->update(['reserved_parcel_count' => 0]);

    foreach ([6 => false, 5 => true, 0 => true] as $available => $low) {
        StoreCreditLedgerEntry::create([
            'store_id' => $store->id, 'entry_type' => CreditLedgerEntryType::AdjustmentCredit,
            'delta' => $available - creditCheckoutBalance($store), 'source_key' => "low-test:{$available}",
        ]);
        $this->withToken($token)->getJson('/api/v1/store-owner/access-status')->assertOk()
            ->assertJsonPath('data.available_credits', $available)
            ->assertJsonPath('data.credits_low', $low);
    }
});

it('keeps an old top-up with a live checkout waiting, and sweeps a stale start out of the way of a new one', function () {
    Http::fake([
        'api.paymongo.com/v1/checkout_sessions/cs_old' => Http::response(creditCheckoutSession('cs_old')),
        'api.paymongo.com/v1/checkout_sessions' => Http::response(creditCheckoutSession('cs_new')),
    ]);
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $live = creditCheckoutPurchase($store, 'cs_old');
    $live->update(['submitted_at' => now()->subDay()]);

    $this->withToken($token)->getJson("/api/v1/store-owner/credit-purchases/{$live->id}")
        ->assertOk()->assertJsonPath('data.status', 'pending');
    $live->update(['status' => CreditPurchaseStatus::Cancelled]);

    // An old proof-flow row has no submitted_at; its created_at dates it.
    $legacy = StoreCreditPurchase::factory()->create(['store_id' => $store->id, 'status' => CreditPurchaseStatus::Pending, 'submitted_at' => null]);
    $legacy->forceFill(['created_at' => now()->subHour()])->save();
    $plan = CreditPlan::factory()->create(['is_active' => true]);

    $this->withToken($token)->withHeader('Idempotency-Key', 'after-stale')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertCreated()->assertJsonPath('data.checkout_url', 'https://checkout.paymongo.com/cs_new');
    expect($legacy->fresh()->status)->toBe(CreditPurchaseStatus::Failed);
});

it('lets the refused key start a top-up once the open one is cancelled', function () {
    Http::fake([
        'api.paymongo.com/v1/checkout_sessions' => Http::response(creditCheckoutSession('cs_again')),
        'api.paymongo.com/v1/checkout_sessions/cs_open/expire' => Http::response(creditCheckoutSession('cs_open', 'expired')),
        'api.paymongo.com/v1/checkout_sessions/cs_open' => Http::sequence()->push(creditCheckoutSession('cs_open'))->push(creditCheckoutSession('cs_open', 'expired')),
    ]);
    $store = Store::factory()->create();
    $token = bookingActor($store->owner->user);
    $open = creditCheckoutPurchase($store, 'cs_open');
    $plan = CreditPlan::factory()->create(['is_active' => true]);
    $start = fn () => $this->withToken($token)->withHeader('Idempotency-Key', 'refused-first')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id]);

    $start()->assertConflict()->assertJsonPath('errors.domain.0', 'CREDIT_PURCHASE_OPEN');
    $this->withToken($token)->postJson("/api/v1/store-owner/credit-purchases/{$open->id}/cancel")->assertOk();
    // The refusal rolled its idempotency record back, so the same key is a fresh start.
    $start()->assertCreated()->assertJsonPath('data.status', 'pending');
});

it('refuses a top-up from a shopper', function () {
    $plan = CreditPlan::factory()->create(['is_active' => true]);

    $this->withToken(bookingActor(User::factory()->create()))->withHeader('Idempotency-Key', 'shopper')
        ->postJson('/api/v1/store-owner/credit-purchases', ['credit_plan_id' => $plan->id])
        ->assertForbidden();
    Http::assertNothingSent();
});

it('never shows a top-up’s live checkout link in the administrator list', function () {
    $purchase = creditCheckoutPurchase(Store::factory()->create(), 'cs_private');

    $this->withToken(adminToken(administrator()))->getJson('/api/v1/admin/credit-purchases')
        ->assertOk()->assertJsonPath('data.0.id', $purchase->id)->assertJsonPath('data.0.checkout_url', null);
});
