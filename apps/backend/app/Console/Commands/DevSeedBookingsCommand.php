<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Local stand-in for the shoppers there is no second phone for. Every booking goes through the
 * real API routes (validation, eligibility, actions, transactions), so each one reaches its state
 * the way the app would reach it; nothing is written to a table directly.
 */
class DevSeedBookingsCommand extends Command
{
    protected $signature = 'bookings:dev-seed {email : The store owner\'s email}
        {--force : Also run against a database that is not SQLite}';

    protected $description = 'Local only: create shopper bookings in every Store Owner Bookings state (each run adds a new set)';

    private const SHOPPERS = [
        'juan' => ['Juan', 'Santos'],
        'ella' => ['Ella', 'Villanueva'],
        'bea' => ['Bea', 'Santos'],
        'liza' => ['Liza', 'Ramos'],
        'mario' => ['Mario', 'Cruz'],
        'rosa' => ['Rosa', 'Lim'],
    ];

    public function handle(): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('bookings:dev-seed only runs in the local or testing environment.');

            return self::FAILURE;
        }
        // APP_ENV=local says nothing about where the rows land: a .env can point local at a shared
        // database, or send receipts to Cloudinary. Ask before either.
        if (config('database.default') !== 'sqlite' && ! $this->option('force')) {
            $this->error('The database is not SQLite. Re-run with --force if it really is a local one.');

            return self::FAILURE;
        }
        if (config('private-files.driver') !== 'local') {
            $this->error('Private files are not on the local disk, so the receipts would upload. Set PRIVATE_FILES_DISK=local.');

            return self::FAILURE;
        }
        $owner = User::query()->where('email', strtolower((string) $this->argument('email')))->first();
        $store = $owner?->storeOwnerProfile?->currentStore;
        if (! $store) {
            $this->error('No store found for that email.');

            return self::FAILURE;
        }
        $ownerToken = $owner->createToken('dev-seed')->plainTextToken;
        $tokens = collect(self::SHOPPERS)->map(fn (array $name, string $key) => $this->shopper($key, ...$name)->createToken('dev-seed')->plainTextToken);
        $failures = 0;

        $steps = [
            'Juan: On-Demand request with a ₱650 advance' => fn () => $this->book($tokens['juan'], $store->id, 'on_demand', 'cash', [
                $this->parcel('small', 'J&T Express', ['is_cod' => true, 'cod_amount' => '650.00', 'deferred_cod_requested' => true]),
            ]),
            'Ella: Pre-Scheduled request, 3 parcels, ₱650 COD funding' => fn () => $this->book($tokens['ella'], $store->id, 'pre_scheduled', 'gcash', [
                $this->parcel('small', 'Shopee Xpress', ['is_cod' => true, 'cod_amount' => '650.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']], true),
                $this->parcel('medium', 'LBC', [], true),
                $this->parcel('small', 'Flash Express', [], true),
            ]),
            // The COD parcel is parcel 1 (Shopee Xpress), the same as Ella's request above; the parcel flow's cod-receive walks this one.
            'Ella: active, 3 parcels arriving, ₱650 COD on parcel 1' => fn () => $this->confirmPayment($ownerToken, $this->submit($tokens['ella'], $this->accept($ownerToken, $this->book($tokens['ella'], $store->id, 'pre_scheduled', 'gcash', [
                $this->parcel('small', 'Shopee Xpress', ['is_cod' => true, 'cod_amount' => '650.00', 'cod_funding' => ['mode' => 'digital', 'digital_payment_provider' => 'gcash']], true),
                $this->parcel('medium', 'LBC', [], true),
                $this->parcel('small', 'Ninja Van', [], true),
            ])), 'gcash')),
            'Mario: Walk-In request' => fn () => $this->book($tokens['mario'], $store->id, 'walk_in', 'cash', [$this->parcel('small', 'J&T Express')]),
            'Ella: GCash receipt to verify' => fn () => $this->submit($tokens['ella'], $this->accept($ownerToken, $this->book($tokens['ella'], $store->id, 'pre_scheduled', 'gcash', [
                $this->parcel('small', 'LBC', [], true), $this->parcel('small', 'J&T Express', [], true), $this->parcel('medium', 'Ninja Van', [], true),
            ])), 'gcash'),
            'Bea: Maya receipt to verify' => fn () => $this->submit($tokens['bea'], $this->accept($ownerToken, $this->book($tokens['bea'], $store->id, 'pre_scheduled', 'maya', [
                $this->parcel('small', 'Shopee Xpress', [], true),
            ])), 'maya'),
            'Liza: accepted, waiting for her GCash payment' => fn () => $this->accept($ownerToken, $this->book($tokens['liza'], $store->id, 'pre_scheduled', 'gcash', [
                $this->parcel('small', 'J&T Express', [], true), $this->parcel('medium', 'LBC', [], true),
            ])),
            'Rosa: Walk-In accepted, cash due at the counter' => function () use ($tokens, $store, $ownerToken) {
                // A Walk-In is accepted only with the shopper's booking QR, as at the counter.
                $id = $this->book($tokens['rosa'], $store->id, 'walk_in', 'cash', [$this->parcel('small', 'Flash Express')]);

                return $this->accept($ownerToken, $id, $this->api('GET', "/bookings/{$id}/booking-qr", $tokens['rosa'])['data']['booking_qr']);
            },
        ];

        try {
            foreach ($steps as $label => $step) {
                try {
                    $this->info("{$label}: booking #".$step());
                } catch (\RuntimeException $e) {
                    $failures++;
                    $this->warn("{$label}: skipped. {$e->getMessage()}");
                }
            }
        } finally {
            // The tokens only drove this run; none outlives it.
            PersonalAccessToken::query()->where('name', 'dev-seed')->delete();
        }

        return $failures === 0 ? self::SUCCESS : self::FAILURE;
    }

    private function shopper(string $key, string $first, string $last): User
    {
        $email = "dev-{$key}@abotsari.test";
        $user = User::query()->where('email', $email)->first()
            ?? User::factory()->shopper()->create(['email' => $email, 'first_name' => $first, 'last_name' => $last, 'email_verified_at' => now()]);
        $user->shopperProfile ?? $user->shopperProfile()->create();

        return $user;
    }

    private function parcel(string $size, string $courier, array $extra = [], bool $scheduled = false): array
    {
        return [
            'size_category' => $size,
            'content_category' => 'other',
            'courier_name' => $courier,
            'is_cod' => false,
            'deferred_cod_requested' => false,
            ...($scheduled ? ['expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString()] : []),
            ...$extra,
        ];
    }

    private function book(string $token, int $storeId, string $type, string $method, array $parcels): int
    {
        return $this->api('POST', '/bookings', $token, [
            'store_id' => $storeId,
            'booking_type' => $type,
            'service_fee_payment_method' => $method,
            'terms_version' => (string) config('booking.terms_version'),
            'parcels' => $parcels,
        ])['data']['id'];
    }

    private function accept(string $ownerToken, int $booking, ?string $qr = null): int
    {
        $this->api('POST', "/store-owner/bookings/{$booking}/accept", $ownerToken, $qr ? ['booking_qr' => $qr] : []);

        return $booking;
    }

    private function submit(string $token, int $booking, string $method): int
    {
        $this->api('POST', "/bookings/{$booking}/payment-references", $token, [
            'payment_method' => $method,
            'external_reference' => strtoupper("{$method}-".Str::random(8)),
        ], ['proof' => UploadedFile::fake()->image('receipt.jpg', 540, 960)]);

        return $booking;
    }

    /** Confirms the booking's submitted wallet payment, which activates it. */
    private function confirmPayment(string $ownerToken, int $booking): int
    {
        foreach ($this->api('GET', '/store-owner/payment-references?booking_id='.$booking, $ownerToken)['data'] as $reference) {
            if ($reference['booking_id'] === $booking && $reference['status'] === 'submitted') {
                $this->api('POST', "/store-owner/payment-references/{$reference['id']}/confirm", $ownerToken);
            }
        }

        return $booking;
    }

    /** @return array<string, mixed> */
    private function api(string $method, string $uri, string $token, array $data = [], array $files = []): array
    {
        $server = ['HTTP_AUTHORIZATION' => "Bearer {$token}", 'HTTP_ACCEPT' => 'application/json', 'HTTP_IDEMPOTENCY_KEY' => (string) Str::uuid()];
        $request = $files === []
            ? Request::create("/api/v1{$uri}", $method, [], [], [], [...$server, 'CONTENT_TYPE' => 'application/json'], $data === [] ? null : json_encode($data))
            : Request::create("/api/v1{$uri}", $method, $data, [], $files, $server);
        // Each call authenticates afresh; a guard would otherwise keep the previous caller.
        auth()->forgetGuards();
        $response = app(Kernel::class)->handle($request);
        $body = json_decode((string) $response->getContent(), true) ?? [];
        if (! $response->isSuccessful()) {
            throw new \RuntimeException("{$method} {$uri} answered {$response->getStatusCode()}: ".json_encode($body['errors'] ?? $body['message'] ?? $body));
        }

        return $body;
    }
}
