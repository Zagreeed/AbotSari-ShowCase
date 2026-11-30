<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Exceptions\BusinessRuleException;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Support\Money;
use Closure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * PayMongo hosted checkout for parcel-credit purchases. Only GCash and Maya are offered, so every
 * paid session maps onto PaymentMethod (PRODUCT.md). An sk_test_ key moves no real money.
 *
 * Test keys only: live checkout is not approved product scope yet, so a live key reads as no key.
 */
final class PayMongoCheckout
{
    private const SESSIONS = 'https://api.paymongo.com/v1/checkout_sessions';

    /** PayMongo payment source type => the method AbotSari records. */
    public const SOURCE_METHODS = ['gcash' => PaymentMethod::Gcash, 'paymaya' => PaymentMethod::Maya];

    public function available(): bool
    {
        return $this->testMode();
    }

    public function testMode(): bool
    {
        return str_starts_with((string) $this->key(), 'sk_test_');
    }

    /** @return array{id: string, url: string} */
    public function create(StoreCreditPurchase $purchase, User $owner): array
    {
        $return = route('credit-purchases.return', ['purchase' => $purchase->id]);
        $response = $this->send(fn (PendingRequest $http): Response => $http->post(self::SESSIONS, ['data' => ['attributes' => [
            'line_items' => [[
                'name' => "{$purchase->plan_name}, {$purchase->parcel_credits} parcel credits",
                'amount' => Money::toCents((string) $purchase->amount),
                'currency' => $purchase->currency,
                'quantity' => 1,
            ]],
            'payment_method_types' => array_keys(self::SOURCE_METHODS),
            'description' => 'AbotSari parcel credits',
            'reference_number' => "credit-{$purchase->id}",
            'metadata' => ['purchase_id' => (string) $purchase->id],
            'billing' => ['name' => $owner->name, 'email' => $owner->email],
            'success_url' => $return,
            'cancel_url' => $return,
            'send_email_receipt' => true,
        ]]]));
        $this->assertSuccessful($response, 'create');

        return ['id' => (string) $response->json('data.id'), 'url' => (string) $response->json('data.attributes.checkout_url')];
    }

    /** @return array<string, mixed> The session's attributes, including `status` and `payments`. */
    public function retrieve(string $sessionId): array
    {
        $response = $this->send(fn (PendingRequest $http): Response => $http->get(self::SESSIONS.'/'.rawurlencode($sessionId)));
        $this->assertSuccessful($response, 'retrieve');

        return (array) $response->json('data.attributes');
    }

    /** False when PayMongo refuses: the session is already paid, has a payment in progress, or is expired. */
    public function expire(string $sessionId): bool
    {
        $response = $this->send(fn (PendingRequest $http): Response => $http->post(self::SESSIONS.'/'.rawurlencode($sessionId).'/expire'));
        if ($response->status() === 400) {
            return false;
        }
        $this->assertSuccessful($response, 'expire');

        return true;
    }

    public static function unavailable(): BusinessRuleException
    {
        return new BusinessRuleException('CREDIT_CHECKOUT_UNAVAILABLE', 'Credit checkout is not available right now. Try again in a few minutes.', 503);
    }

    /** @param Closure(PendingRequest): Response $request */
    private function send(Closure $request): Response
    {
        if (! $this->available()) {
            throw self::unavailable();
        }

        try {
            return $request(Http::withBasicAuth((string) $this->key(), '')->acceptJson()->asJson()->connectTimeout(5)->timeout(15));
        } catch (ConnectionException) {
            Log::warning('paymongo.checkout.unreachable');

            throw self::unavailable();
        }
    }

    private function assertSuccessful(Response $response, string $operation): void
    {
        if ($response->successful()) {
            return;
        }
        Log::warning('paymongo.checkout.failed', ['operation' => $operation, 'status' => $response->status(), 'codes' => array_column((array) $response->json('errors'), 'code')]);

        throw self::unavailable();
    }

    private function key(): ?string
    {
        return config('services.paymongo.secret_key');
    }
}
