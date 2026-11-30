<?php

namespace App\Console\Commands;

use App\Actions\Booking\ExpireBookings;
use App\Actions\Credit\ConfirmCreditPurchase;
use App\Actions\StoreApplication\CreateStoreApplication;
use App\Actions\StoreApplication\SubmitStoreApplication;
use App\Actions\StoreApplication\UploadStoreDocument;
use App\Contracts\PrivateFileStore;
use App\Enums\BookingStatus;
use App\Enums\DocumentType;
use App\Enums\UserRole;
use App\Models\AdministratorProfile;
use App\Models\Booking;
use App\Models\CreditPlan;
use App\Models\Notification;
use App\Models\OutboxEvent;
use App\Models\Parcel;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\Admin\CreditPlanManagementService;
use App\Services\Admin\StoreApplicationReviewService;
use App\Services\StoreCreditBalanceService;
use App\Support\Demo\DemoData;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification as NotificationFacade;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use RuntimeException;
use SplPriorityQueue;
use Throwable;

/**
 * Plays about six months of AbotSari operations into the database: owners apply, the admin reviews,
 * stores open, shoppers book, owners accept, payments are confirmed, parcels arrive and are claimed,
 * shoppers rate, and stores top up credits. Every step runs through the real API routes or actions
 * at a simulated time (Carbon test-now), in time order, so every timestamp, audit row, ledger entry
 * and notification is backdated and consistent. Steps dated after the real now never run, so the
 * tail is a genuine live state. demo:remove deletes all of it; every demo email ends in DemoData::DOMAIN.
 */
class DemoSeedCommand extends Command
{
    protected $signature = 'demo:seed
        {--password= : Shared password for every demo account (at least 8 characters)}
        {--admin= : Administrator recorded as the reviewer (default: the first one)}
        {--seed=2026 : Random seed; the same seed gives the same history}
        {--scale=1 : Size multiplier; 1 is about 25 stores, 150 shoppers and 2,500 bookings}
        {--days=183 : How many days of history}
        {--force : Required in production}';

    protected $description = 'Seed about six months of demo operations (removable with demo:remove)';

    /** The pricing guide's credit packs (knowledge/01-product/ABOTSARI_PRICING_MODEL.md section 6). */
    private const PACKS = [['sakto', 'Sakto', 15, '99.00'], ['suki', 'Suki', 35, '199.00'], ['bossing', 'Bossing', 80, '399.00']];

    private const HOUR_WEIGHTS = [7 => 2, 8 => 4, 9 => 5, 10 => 6, 11 => 8, 12 => 9, 13 => 7, 14 => 5, 15 => 5, 16 => 6, 17 => 8, 18 => 9, 19 => 8, 20 => 5, 21 => 2];

    private SplPriorityQueue $queue;

    private int $serial = 0;

    private CarbonImmutable $realNow;

    private AdministratorProfile $admin;

    private string $password;

    private string $documentDriver;

    private bool $failCheckout = false;

    private int $people = 0;

    /** @var array<int, string> user id => bearer token */
    private array $tokens = [];

    /** @var array<int, array{owner: User, weight: float, wallets: list<string>, deferred: bool}> store id => facts */
    private array $live = [];

    /** @var list<User> */
    private array $shoppers = [];

    /** @var array<int, list<int>> shopper id => favourite store ids */
    private array $favourites = [];

    /** @var array<string, int> */
    private array $refusals = [];

    /** @var array<int, int> plan code => id */
    private array $packs = [];

    public function handle(): int
    {
        if (app()->isProduction() && ! $this->option('force')) {
            $this->error('This is production. Re-run with --force (abot demo-seed does this after a backup).');

            return self::FAILURE;
        }
        $this->password = (string) $this->option('password');
        if (strlen($this->password) < 8) {
            $this->error('Pass --password= with at least 8 characters: every demo account signs in with it.');

            return self::FAILURE;
        }
        if (User::withTrashed()->where('email', 'like', '%@'.DemoData::DOMAIN)->exists()) {
            $this->error('Demo data already exists. Run demo:remove first.');

            return self::FAILURE;
        }
        $admin = AdministratorProfile::query()->with('user')
            ->when($this->option('admin'), fn ($query, $email) => $query->whereRelation('user', 'email', strtolower($email)))->first();
        if (! $admin) {
            $this->error('No administrator found. Create one first (abot admin-add).');

            return self::FAILURE;
        }
        $this->admin = $admin;
        // Hashed once: a few hundred bcrypt rounds would take most of a minute.
        $this->password = Hash::make($this->password);
        $this->realNow = CarbonImmutable::now();
        mt_srand((int) $this->option('seed'));

        $this->ensurePacks();
        $keysFrom = (int) DB::table('idempotency_keys')->max('id');
        $this->fakeOutsideWorld();
        $this->schedule((float) $this->option('scale'), max(14, (int) $this->option('days')));

        $bar = $this->output->createProgressBar($this->queue->count());
        try {
            while (! $this->queue->isEmpty()) {
                [$timestamp, $step] = $this->queue->extract();
                Carbon::setTestNow(Carbon::createFromTimestamp($timestamp));
                try {
                    $step();
                } catch (Throwable $e) {
                    $this->refused($e);
                }
                $bar->setMaxSteps(max($bar->getMaxSteps(), $bar->getProgress() + $this->queue->count() + 1));
                $bar->advance();
            }
        } finally {
            Carbon::setTestNow();
            PersonalAccessToken::query()->where('name', 'demo-seed')->delete();
        }
        $bar->finish();
        $this->newLine(2);
        // Replay keys only guard a retry within a day, and the reviewer's ones couldn't be told apart
        // later. They were also the largest table, which matters for the 5 MB backup cap.
        DB::table('idempotency_keys')->where('id', '>', $keysFrom)->where(fn ($q) => $q->where('user_id', $this->admin->user_id)
            ->orWhereIn('user_id', User::query()->where('email', 'like', '%@'.DemoData::DOMAIN)->select('id')))->delete();
        $this->finish();

        return self::SUCCESS;
    }

    /** The three packs become the only plans. They are real configuration, so demo:remove keeps them. */
    private function ensurePacks(): void
    {
        $service = app(CreditPlanManagementService::class);
        $codes = array_column(self::PACKS, 0);
        foreach (self::PACKS as [$code, $name, $credits, $price]) {
            $attributes = ['code' => $code, 'name' => $name, 'parcel_credits' => $credits, 'price' => $price, 'currency' => 'PHP', 'is_active' => true];
            $plan = CreditPlan::withTrashed()->where('code', $code)->first();
            if (! $plan) {
                $plan = $service->create($this->admin->user, $attributes, (string) Str::uuid());
                $this->line("Credit pack created: {$name}");
            } elseif ($plan->trashed() || ! $plan->is_active || $plan->name !== $name || (int) $plan->parcel_credits !== $credits || (string) $plan->price !== $price) {
                $plan->restore();
                $plan = $service->update($this->admin->user, $plan, $attributes);
                $this->line("Credit pack updated to the pricing guide: {$name}");
            }
            $this->packs[$code] = $plan->id;
        }
        foreach (CreditPlan::withTrashed()->whereNotIn('code', $codes)->get() as $old) {
            if (! $old->purchases()->exists()) {
                $old->forceDelete();
                $this->line("Credit plan deleted: {$old->name}");
            } elseif (! $old->trashed()) {
                if ($old->is_active) {
                    $service->setActive($this->admin->user, $old, false, (string) Str::uuid());
                }
                $old->delete();
                $this->warn("Credit plan {$old->name} has purchases, so it was retired instead of deleted.");
            }
        }
    }

    private function fakeOutsideWorld(): void
    {
        // Demo addresses never receive mail. PayMongo is answered locally: checkouts are simulated.
        Mail::fake();
        NotificationFacade::fake();
        config(['services.paymongo.secret_key' => 'sk_test_demo_seed']);
        Http::fake(['api.paymongo.com/*' => fn (ClientRequest $request) => $this->failCheckout
            ? Http::response(['errors' => [['code' => 'demo_unavailable']]], 503)
            // Only a cancel reads a session back, so a read answers "expired": the owner closed the checkout.
            : Http::response(['data' => ['id' => 'cs_demo_'.Str::random(24), 'attributes' => [
                'checkout_url' => 'https://checkout.paymongo.com/demo', 'status' => $request->method() === 'GET' ? 'expired' : 'active', 'payments' => [],
            ]]])]);

        // Store documents go to the real file store, in a separate demo folder. Receipt photos and
        // payment proofs stay on the local disk of whichever container runs this: nobody opens them.
        $this->documentDriver = (string) config('private-files.driver');
        config(['private-files.cloudinary.folder' => rtrim((string) config('private-files.cloudinary.folder'), '/').'/demo', 'private-files.driver' => 'local']);
        app()->forgetInstance(PrivateFileStore::class);
    }

    private function schedule(float $scale, int $days): void
    {
        $this->queue = new SplPriorityQueue;
        $start = $this->realNow->setTimezone('Asia/Manila')->subDays($days)->startOfDay();

        $stores = max(3, (int) round(25 * $scale));
        for ($i = 0; $i < $stores; $i++) {
            $approveDay = 1 + intdiv(($days - 10) * $i, $stores) + mt_rand(0, 3);
            $this->at($start->addDays(max(0, $approveDay - mt_rand(1, 3)))->addMinutes(mt_rand(8 * 60, 20 * 60)), fn () => $this->apply($i, 'approve'));
        }
        $extras = $scale >= 0.5 ? ['pending' => 3, 'reject' => 2, 'changes' => 2] : ['pending' => 1, 'reject' => 1, 'changes' => 1];
        $n = $stores;
        foreach ($extras as $fate => $count) {
            for ($k = 0; $k < $count; $k++, $n++) {
                $day = $fate === 'pending' ? $days - mt_rand(1, 4) : mt_rand(20, $days - 10);
                $index = $n;
                $this->at($start->addDays($day)->addMinutes(mt_rand(8 * 60, 20 * 60)), fn () => $this->apply($index, $fate));
            }
        }

        $shoppers = max(8, (int) round(150 * $scale));
        for ($i = 0; $i < $shoppers; $i++) {
            // Sign-ups grow over time: density rises linearly, and a few are there from the start.
            $at = $i < 5 ? $start->addHours(mt_rand(1, 72)) : $start->addMinutes((int) ($days * 1440 * sqrt(mt_rand() / mt_getrandmax())));
            $this->at($at, fn () => $this->join());
        }

        for ($d = 0; $d < $days; $d++) {
            $day = $start->addDays($d);
            $expected = $scale * (3 + 22 * ($d / $days) ** 1.3) * ($day->isWeekend() ? 1.2 : 1.0);
            $count = (int) floor($expected + mt_rand() / mt_getrandmax());
            for ($b = 0; $b < $count; $b++) {
                $this->at($day->setTime($this->weighted(self::HOUR_WEIGHTS), mt_rand(0, 59)), fn () => $this->book());
            }
            for ($half = 0; $half < 48; $half++) {
                $this->at($day->addMinutes(30 * $half + 1), fn () => app(ExpireBookings::class)->handleDue());
            }
        }
    }

    /** Runs $step at $when. The real future never happens, so the final state is a live one. */
    private function at(\DateTimeInterface $when, Closure $step): void
    {
        $timestamp = $when->getTimestamp();
        if ($timestamp <= $this->realNow->getTimestamp()) {
            $this->queue->insert([$timestamp, $step], [-$timestamp, -(++$this->serial)]);
        }
    }

    private function later(int $minMinutes, int $maxMinutes, Closure $step): void
    {
        $this->at(now()->addMinutes(mt_rand($minMinutes, $maxMinutes)), $step);
    }

    // ---- Stores -------------------------------------------------------------------------------

    private function apply(int $index, string $fate): void
    {
        $owner = $this->person(UserRole::StoreOwner);
        $profile = $owner->storeOwnerProfile()->create();
        [, $barangay, $city, $lat, $lng] = DemoData::BARANGAYS[$index % count(DemoData::BARANGAYS)];
        $nickname = DemoData::STORE_OWNERS[$index % count(DemoData::STORE_OWNERS)];
        $name = $nickname."'s ".DemoData::STORE_SUFFIXES[$index % count(DemoData::STORE_SUFFIXES)];

        $store = app(CreateStoreApplication::class)->handle($profile, [
            'name' => $name, 'address' => mt_rand(1, 400).' '.DemoData::STREETS[mt_rand(0, count(DemoData::STREETS) - 1)],
            'barangay' => $barangay, 'city' => $city,
            'latitude' => round($lat + mt_rand(-20, 20) / 10000, 7), 'longitude' => round($lng + mt_rand(-20, 20) / 10000, 7),
            'description' => "Neighborhood sari-sari store in {$barangay}. Parcels kept behind the counter.",
        ], (string) Str::uuid());
        foreach (range(1, 7) as $weekday) {
            $store->operatingHours()->create(['weekday' => $weekday, 'is_closed' => false, 'opens_at' => '07:00:00', 'closes_at' => '21:00:00']);
        }
        $this->withDocumentStore(function () use ($store, $owner, $name): void {
            foreach (DocumentType::cases() as $type) {
                $expires = $type === DocumentType::StorePhoto ? null : CarbonImmutable::now('Asia/Manila')->addMonths(mt_rand(14, 30))->toDateString();
                app(UploadStoreDocument::class)->handle($store, $owner, $type, $this->image($name, $type), $expires, (string) Str::uuid());
            }
        });
        $store = app(SubmitStoreApplication::class)->handle($store, $owner, (string) Str::uuid());
        if ($fate !== 'pending') {
            $this->later(4 * 60, 48 * 60, fn () => $this->review($store->id, $fate));
        }
    }

    private function review(int $storeId, string $fate): void
    {
        $store = Store::query()->findOrFail($storeId);
        $review = app(StoreApplicationReviewService::class);
        match ($fate) {
            'reject' => $review->reject($this->admin, $store, 'The business permit is for a different address than the store pin.', (string) Str::uuid()),
            'changes' => $review->requestChanges($this->admin, $store, 'The barangay clearance photo is cut off at the bottom. Please retake it flat, with all four corners visible.',
                $store->documents()->where('document_type', DocumentType::BarangayClearance)->pluck('id')->all(), (string) Str::uuid()),
            default => $review->approve($this->admin, $store, $store->documents()->pluck('id')->all(), (string) Str::uuid()),
        };
        if ($fate === 'approve') {
            $this->later(60, 20 * 60, fn () => $this->setUp($storeId));
        }
    }

    private function setUp(int $storeId): void
    {
        $owner = Store::query()->with('owner.user')->findOrFail($storeId)->owner->user;
        $settings = $this->api('GET', '/store-owner/store/settings', $owner)['data'];
        $wallets = mt_rand(1, 10) <= 6 ? ['gcash', 'maya'] : ['gcash'];
        $deferred = mt_rand(1, 10) <= 3;
        $sundayClosed = mt_rand(1, 10) <= 3;
        $this->api('PATCH', '/store-owner/store/settings', $owner, [
            ...collect($settings)->except(['current_parcel_count', 'reserved_parcel_count', 'setup_completed_at', 'operating_hours', 'payment_methods'])->all(),
            'max_parcel_capacity' => mt_rand(3, 8) * 5,
            'deferred_cod_enabled' => $deferred,
            'max_deferred_cod_amount' => $deferred ? '2000.00' : $settings['max_deferred_cod_amount'],
            'digital_cod_prefunding_enabled' => true,
            'max_digital_cod_amount' => '5000.00',
            'operating_hours' => array_map(fn (int $weekday): array => $weekday === 7 && $sundayClosed
                ? ['weekday' => 7, 'is_closed' => true, 'opens_at' => null, 'closes_at' => null]
                : ['weekday' => $weekday, 'is_closed' => false, 'opens_at' => '07:00', 'closes_at' => $weekday === 7 ? '18:00' : '21:00'], range(1, 7)),
            'payment_methods' => [
                ['method' => 'cash', 'is_enabled' => true, 'account_identifier' => null, 'instructions' => null],
                ['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => '0917'.mt_rand(1000000, 9999999), 'instructions' => 'Send to this GCash number, then enter the reference.'],
                ['method' => 'maya', 'is_enabled' => in_array('maya', $wallets, true), 'account_identifier' => in_array('maya', $wallets, true) ? '0918'.mt_rand(1000000, 9999999) : null, 'instructions' => null],
            ],
        ]);
        $this->api('POST', '/store-owner/store/open', $owner);
        $this->live[$storeId] = ['owner' => $owner, 'weight' => mt_rand(5, 20) / 10, 'wallets' => $wallets, 'deferred' => $deferred];
    }

    /** Buys a pack when a store runs low, the way an owner tops up before taking more parcels. */
    private function topUpIfLow(int $storeId, int $needed): void
    {
        $store = Store::query()->with('settings')->findOrFail($storeId);
        if (app(StoreCreditBalanceService::class)->for($store)['available_credits'] > $needed + 5) {
            return;
        }
        $owner = $this->live[$storeId]['owner'];
        $code = $this->weighted(['sakto' => 5, 'suki' => 4, 'bossing' => $this->live[$storeId]['weight'] > 1.4 ? 4 : 1]);
        if (mt_rand(1, 100) <= 4) {
            // A checkout that could not start: recorded as failed, and the owner tries again.
            $this->failCheckout = true;
            $this->attempt('credit.checkout_failed', fn () => $this->api('POST', '/store-owner/credit-purchases', $owner, ['credit_plan_id' => $this->packs[$code]]));
            $this->failCheckout = false;
        }
        $id = $this->api('POST', '/store-owner/credit-purchases', $owner, ['credit_plan_id' => $this->packs[$code]])['data']['id'];
        if (mt_rand(1, 100) <= 3) {
            // Closed the checkout without paying, then bought again.
            $this->api('POST', "/store-owner/credit-purchases/{$id}/cancel", $owner);
            $id = $this->api('POST', '/store-owner/credit-purchases', $owner, ['credit_plan_id' => $this->packs[$code]])['data']['id'];
        }
        app(ConfirmCreditPurchase::class)->handle(StoreCreditPurchase::query()->findOrFail($id), 'pay_demo_'.Str::random(20), mt_rand(0, 1) ? 'gcash' : 'paymaya');
    }

    // ---- Shoppers and bookings ----------------------------------------------------------------

    private function join(): void
    {
        $user = $this->person(UserRole::Shopper);
        $user->shopperProfile()->create();
        $this->shoppers[] = $user;
    }

    private function book(): void
    {
        if ($this->live === [] || $this->shoppers === []) {
            return;
        }
        $shopper = $this->shoppers[mt_rand(0, count($this->shoppers) - 1)];
        $storeId = $this->pickStore($shopper);
        $store = $this->live[$storeId];

        $type = $this->weighted(['walk_in' => 45, 'pre_scheduled' => 35, 'on_demand' => 20]);
        $deferred = $type === 'on_demand' && $store['deferred'] && mt_rand(1, 10) <= 4;
        $wallet = $store['wallets'][mt_rand(0, count($store['wallets']) - 1)];
        $method = match (true) {
            $deferred => 'cash',
            $type === 'walk_in' => mt_rand(1, 100) <= 65 ? 'cash' : $wallet,
            default => $wallet,
        };
        $count = $deferred ? 1 : $this->weighted([1 => 65, 2 => 25, 3 => 10]);
        $today = CarbonImmutable::now('Asia/Manila')->startOfDay();
        $from = $today->addDays(mt_rand(1, 3));
        $until = $from->addDays(mt_rand(1, 3));
        $parcels = [];
        for ($p = 0; $p < $count; $p++) {
            $cod = $deferred || mt_rand(1, 100) <= 25;
            $amount = $deferred ? mt_rand(3, 30) * 50 : mt_rand(3, 60) * 50;
            $parcels[] = [
                'size_category' => mt_rand(1, 100) <= 75 ? 'small' : 'medium',
                'content_category' => DemoData::CONTENTS[mt_rand(0, count(DemoData::CONTENTS) - 1)],
                'courier_name' => DemoData::COURIERS[mt_rand(0, count(DemoData::COURIERS) - 1)],
                'tracking_number' => strtoupper(Str::random(2)).mt_rand(100000000, 999999999),
                'description' => DemoData::DESCRIPTIONS[mt_rand(0, count(DemoData::DESCRIPTIONS) - 1)],
                'is_cod' => $cod,
                ...($cod ? ['cod_amount' => $amount.'.00'] : []),
                'deferred_cod_requested' => $deferred,
                ...($cod && ! $deferred ? ['cod_funding' => $method === 'cash' ? ['mode' => 'cash'] : ['mode' => 'digital', 'digital_payment_provider' => $method]] : []),
                ...($type === 'pre_scheduled' ? ['expected_from' => $from->toDateString(), 'expected_until' => $until->toDateString()] : []),
            ];
        }

        $this->topUpIfLow($storeId, $count);
        $booking = $this->api('POST', '/bookings', $shopper, [
            'store_id' => $storeId, 'booking_type' => $type, 'service_fee_payment_method' => $method,
            'terms_version' => (string) config('booking.terms_version'), 'parcels' => $parcels,
        ])['data']['id'];

        $owner = $store['owner'];
        $roll = mt_rand(1, 100);
        if ($roll <= 3) {
            $this->later(1, 5, fn () => $this->api('POST', "/bookings/{$booking}/cancel", $shopper, ['reason' => $this->pick(DemoData::CANCEL_REASONS)]));

            return;
        }
        if ($type === 'on_demand' && $roll <= 9) {
            return; // No answer: the 10-minute window lapses and the expiry job marks it expired.
        }
        [$min, $max] = match ($type) {
            'walk_in' => [1, 3],
            'on_demand' => [1, 8],
            default => [5, 180],
        };
        $decline = $roll <= ($type === 'walk_in' ? 5 : 11);
        $this->later($min, $max, function () use ($booking, $owner, $shopper, $type, $method, $decline): void {
            $qr = $type === 'walk_in' ? ['booking_qr' => $this->api('GET', "/bookings/{$booking}/booking-qr", $shopper)['data']['booking_qr']] : [];
            if ($decline) {
                $this->api('POST', "/store-owner/bookings/{$booking}/decline", $owner, ['reason' => $this->pick(DemoData::DECLINE_REASONS), ...$qr]);

                return;
            }
            $this->api('POST', "/store-owner/bookings/{$booking}/accept", $owner, $qr);
            $this->pay($booking, $owner, $shopper, $method);
        });
    }

    private function pay(int $booking, User $owner, User $shopper, string $method): void
    {
        if (Booking::query()->whereKey($booking)->value('status') === BookingStatus::Active) {
            $this->whenActive($booking);

            return;
        }
        if ($method === 'cash') {
            $this->later(1, 3, function () use ($booking, $owner): void {
                $this->api('POST', "/store-owner/bookings/{$booking}/cash-confirmations", $owner);
                $this->whenActive($booking);
            });

            return;
        }
        if (mt_rand(1, 100) <= 4) {
            return; // Never paid: the 30-minute payment window lapses and the booking is cancelled.
        }
        $this->later(2, 20, function () use ($booking, $owner, $shopper, $method): void {
            $this->api('POST', "/bookings/{$booking}/payment-references", $shopper, ['payment_method' => $method, 'external_reference' => $this->walletReference($method)]);
            $this->later(1, 6, function () use ($booking, $owner, $shopper, $method): void {
                $reference = collect($this->api('GET', "/store-owner/payment-references?booking_id={$booking}", $owner)['data'])
                    ->first(fn (array $row): bool => $row['booking_id'] === $booking && $row['status'] === 'submitted');
                if (! $reference) {
                    return;
                }
                if (mt_rand(1, 100) <= 3) {
                    // The reference did not match the wallet: rejected, and the shopper sends the right one.
                    $this->api('POST', "/store-owner/payment-references/{$reference['id']}/reject", $owner, ['reason' => 'Reference number not found in our GCash history.']);
                    $this->later(2, 10, function () use ($booking, $owner, $shopper, $method): void {
                        $this->api('POST', "/bookings/{$booking}/payment-references", $shopper, ['payment_method' => $method, 'external_reference' => $this->walletReference($method)]);
                        $this->later(1, 4, fn () => $this->confirmSubmitted($booking, $owner));
                    });

                    return;
                }
                $this->api('POST', "/store-owner/payment-references/{$reference['id']}/confirm", $owner);
                $this->whenActive($booking);
            });
        });
    }

    private function confirmSubmitted(int $booking, User $owner): void
    {
        foreach ($this->api('GET', "/store-owner/payment-references?booking_id={$booking}", $owner)['data'] as $row) {
            if ($row['booking_id'] === $booking && $row['status'] === 'submitted') {
                $this->api('POST', "/store-owner/payment-references/{$row['id']}/confirm", $owner);
            }
        }
        $this->whenActive($booking);
    }

    /** Schedules each parcel's arrival. About 4% never arrive and expire with their reservation. */
    private function whenActive(int $bookingId): void
    {
        $booking = Booking::query()->with(['parcels.deferredCodRecord', 'store.owner.user', 'shopper.user'])->findOrFail($bookingId);
        if ($booking->status !== BookingStatus::Active) {
            return;
        }
        foreach ($booking->parcels as $parcel) {
            if (mt_rand(1, 100) <= 4) {
                continue;
            }
            $arrival = match ($booking->booking_type->value) {
                'on_demand' => now()->addMinutes(mt_rand(20, 110)),
                'walk_in' => $this->openHours(now()->addMinutes(mt_rand(60, 18 * 60)), $parcel->reservation_expires_at),
                default => $this->openHours(CarbonImmutable::parse($parcel->expected_from->toDateString(), 'Asia/Manila')
                    ->addDays(mt_rand(0, (int) $parcel->expected_from->diffInDays($parcel->expected_until)))->setTime(mt_rand(9, 17), mt_rand(0, 59)), $parcel->reservation_expires_at),
            };
            $this->at($arrival, fn () => $this->receive($booking, $parcel));
        }
    }

    private function receive(Booking $booking, Parcel $parcel): void
    {
        $owner = $booking->store->owner->user;
        $base = "/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}";
        if ($parcel->deferredCodRecord) {
            $this->api('POST', "{$base}/deferred-cod/mark-paid", $owner);
        } elseif ($parcel->is_cod) {
            $this->api('POST', "{$base}/courier-settlement/payment", $owner, ['actual_cod_amount' => (string) $parcel->cod_amount]);
        }
        $this->api('POST', "{$base}/receive", $owner, [], ['receipt_photo' => UploadedFile::fake()->image('receipt.jpg', 480, 640)]);
        $this->at($this->openHours(now()->addMinutes(mt_rand(90, 4 * 1440))), fn () => $this->claim($booking, $parcel));
    }

    private function claim(Booking $booking, Parcel $parcel): void
    {
        $owner = $booking->store->owner->user;
        $shopper = $booking->shopper->user;
        if ($parcel->deferredCodRecord) {
            // The shopper repays the advance in cash at the counter; that settles the service fee too.
            $this->api('POST', "/store-owner/bookings/{$booking->id}/parcels/{$parcel->id}/deferred-cod/confirm-reimbursement", $owner, ['payment_method' => 'cash']);
        }
        $qr = $this->api('POST', "/bookings/{$booking->id}/parcels/{$parcel->id}/claim-qr/regenerate", $shopper)['data']['qr_payload'];
        $verification = $this->api('POST', '/store-owner/claim-verifications', $owner, ['qr_payload' => $qr])['data']['id'];
        $this->api('POST', "/store-owner/claim-verifications/{$verification}/complete", $owner);

        if (Booking::query()->whereKey($booking->id)->value('status') === BookingStatus::Completed && mt_rand(1, 100) <= 60) {
            $this->later(60, 2 * 1440, function () use ($booking, $shopper): void {
                $score = $this->weighted([5 => 55, 4 => 28, 3 => 10, 2 => 5, 1 => 2]);
                $comment = $this->pick(DemoData::REVIEWS[$score]);
                $this->api('POST', "/bookings/{$booking->id}/rating", $shopper, ['score' => $score, ...($comment ? ['comment' => $comment] : [])]);
            });
        }
    }

    private function pickStore(User $shopper): int
    {
        $favourites = array_values(array_filter($this->favourites[$shopper->id] ?? [], fn (int $id): bool => isset($this->live[$id])));
        if ($favourites !== [] && mt_rand(1, 100) <= 75) {
            return $favourites[mt_rand(0, count($favourites) - 1)];
        }
        $id = $this->weighted(array_map(fn (array $store): int => (int) ($store['weight'] * 10), $this->live));
        if (count($favourites) < 2) {
            $this->favourites[$shopper->id][] = $id;
        }

        return $id;
    }

    // ---- Helpers ------------------------------------------------------------------------------

    private function person(UserRole $role): User
    {
        $n = ++$this->people;
        $first = $this->pick(DemoData::FIRST_NAMES);
        $last = $this->pick(DemoData::LAST_NAMES);

        return User::create([
            'role' => $role, 'first_name' => $first, 'last_name' => $last,
            'email' => Str::slug("{$first} {$last}", '.').".{$n}@".DemoData::DOMAIN,
            'mobile_number' => '+63999'.str_pad((string) $n, 7, '0', STR_PAD_LEFT),
            'email_verified_at' => now(), 'mobile_verified_at' => now(), 'password' => $this->password, 'is_active' => true,
        ]);
    }

    /** A time inside 08:00 to 20:00 Manila, never past $limit. */
    private function openHours(\DateTimeInterface $at, ?\DateTimeInterface $limit = null): CarbonImmutable
    {
        $local = CarbonImmutable::instance($at)->setTimezone('Asia/Manila');
        if ($local->hour < 8) {
            $local = $local->setTime(8, mt_rand(0, 59));
        } elseif ($local->hour >= 20) {
            $local = $local->addDay()->setTime(8, mt_rand(0, 59));
        }
        if ($limit && $local->greaterThan($limit)) {
            $local = CarbonImmutable::instance($limit)->subMinutes(mt_rand(30, 120));
        }

        return $local->utc();
    }

    /** @param array<array-key, int> $weights */
    private function weighted(array $weights): int|string
    {
        $roll = mt_rand(1, array_sum($weights));
        foreach ($weights as $key => $weight) {
            if (($roll -= $weight) <= 0) {
                return $key;
            }
        }

        return array_key_last($weights);
    }

    private function pick(array $items): mixed
    {
        return $items[mt_rand(0, count($items) - 1)];
    }

    private function walletReference(string $method): string
    {
        return $method === 'gcash' ? (string) mt_rand(1000000000, 9999999999).mt_rand(100, 999) : strtoupper(Str::random(4)).mt_rand(10000000, 99999999);
    }

    private function attempt(string $label, Closure $step): void
    {
        try {
            $step();
        } catch (Throwable $e) {
            $this->refusals["{$label}: ".$this->reason($e)] = ($this->refusals["{$label}: ".$this->reason($e)] ?? 0) + 1;
        }
    }

    private function refused(Throwable $e): void
    {
        $key = $this->reason($e);
        $this->refusals[$key] = ($this->refusals[$key] ?? 0) + 1;
        if ($this->output->isVerbose()) {
            $this->warn($e->getMessage());
        }
    }

    private function reason(Throwable $e): string
    {
        return $e instanceof RuntimeException && preg_match('/^(\w+) (\S+) answered (\d+): (.*)$/s', $e->getMessage(), $m)
            ? $m[1].' '.preg_replace('/\d+/', '#', $m[2]).' '.$m[3].' '.Str::limit($m[4], 90)
            : class_basename($e).': '.Str::limit($e->getMessage(), 90);
    }

    private function withDocumentStore(Closure $step): void
    {
        config(['private-files.driver' => $this->documentDriver]);
        try {
            $step();
        } finally {
            config(['private-files.driver' => 'local']);
        }
    }

    /** @return array<string, mixed> */
    private function api(string $method, string $uri, User $user, array $data = [], array $files = []): array
    {
        $token = $this->tokens[$user->id] ??= $user->createToken('demo-seed')->plainTextToken;
        $server = [
            'HTTP_AUTHORIZATION' => "Bearer {$token}", 'HTTP_ACCEPT' => 'application/json', 'HTTP_IDEMPOTENCY_KEY' => (string) Str::uuid(),
            // One address per person, so per-address rate limits act as they would for real phones.
            'REMOTE_ADDR' => '10.77.'.(($user->id >> 8) & 255).'.'.($user->id & 255),
        ];
        $request = $files === []
            ? Request::create("/api/v1{$uri}", $method, [], [], [], [...$server, 'CONTENT_TYPE' => 'application/json'], $data === [] ? null : json_encode($data))
            : Request::create("/api/v1{$uri}", $method, $data, [], $files, $server);
        auth()->forgetGuards();
        $response = app(Kernel::class)->handle($request);
        $body = json_decode((string) $response->getContent(), true) ?? [];
        if (! $response->isSuccessful()) {
            throw new RuntimeException("{$method} {$uri} answered {$response->getStatusCode()}: ".json_encode($body['errors']['domain'] ?? $body['errors'] ?? $body['message'] ?? $body));
        }

        return $body;
    }

    /** A labelled card for each document; the store photo is a drawn storefront with an awning. */
    private function image(string $store, DocumentType $type): UploadedFile
    {
        $image = imagecreatetruecolor(900, 620);
        $ink = imagecolorallocate($image, 13, 31, 26);
        if ($type === DocumentType::StorePhoto) {
            $palette = [[214, 69, 65], [230, 126, 34], [39, 174, 96], [41, 128, 185]][mt_rand(0, 3)];
            imagefill($image, 0, 0, imagecolorallocate($image, 250, 244, 232));
            imagefilledrectangle($image, 60, 220, 840, 600, imagecolorallocate($image, 236, 222, 196));
            for ($x = 40; $x < 860; $x += 80) {
                imagefilledrectangle($image, $x, 150, $x + 40, 230, imagecolorallocate($image, ...$palette));
                imagefilledrectangle($image, $x + 40, 150, $x + 80, 230, imagecolorallocate($image, 255, 255, 255));
            }
            imagefilledrectangle($image, 120, 60, 780, 140, imagecolorallocate($image, ...$palette));
            imagestring($image, 5, 140, 90, strtoupper($store), imagecolorallocate($image, 255, 255, 255));
            imagefilledrectangle($image, 140, 300, 760, 470, imagecolorallocate($image, 90, 70, 50));
            imagefilledrectangle($image, 380, 470, 520, 600, imagecolorallocate($image, 70, 50, 35));
            for ($shelf = 0; $shelf < 3; $shelf++) {
                for ($item = 0; $item < 12; $item++) {
                    imagefilledrectangle($image, 160 + $item * 50, 315 + $shelf * 52, 195 + $item * 50, 350 + $shelf * 52, imagecolorallocate($image, mt_rand(80, 255), mt_rand(80, 255), mt_rand(80, 255)));
                }
            }
        } else {
            [$r, $g, $b] = match ($type) {
                DocumentType::BusinessPermit => [246, 238, 226],
                DocumentType::GovernmentId => [228, 239, 235],
                default => [255, 240, 214],
            };
            imagefill($image, 0, 0, imagecolorallocate($image, $r, $g, $b));
            imagerectangle($image, 20, 20, 879, 599, $ink);
            imagestring($image, 5, 50, 60, strtoupper(str_replace('_', ' ', $type->value)), $ink);
            imagestring($image, 5, 50, 100, $store, $ink);
            imagestring($image, 3, 50, 140, 'Demo document', $ink);
            foreach (range(0, 7) as $line) {
                imagefilledrectangle($image, 50, 200 + $line * 40, 350 + ($line * 97) % 450, 210 + $line * 40, imagecolorallocate($image, 160, 150, 140));
            }
        }
        $path = tempnam(sys_get_temp_dir(), 'demo').'.png';
        imagepng($image, $path);
        imagedestroy($image);

        return new UploadedFile($path, "{$type->value}.png", 'image/png', null, true);
    }

    private function finish(): void
    {
        $users = User::query()->where('email', 'like', '%@'.DemoData::DOMAIN);
        // Old notifications are history: drop their queued pushes so nothing bursts out when the scheduler
        // restarts (demo users have no devices anyway). The notifications themselves stay in each inbox.
        OutboxEvent::query()->where('aggregate_type', Notification::class)
            ->whereIn('aggregate_id', Notification::query()->whereIn('recipient_user_id', (clone $users)->select('id'))->select('id'))
            ->delete();

        $stores = Store::query()->whereIn('store_owner_profile_id', fn ($q) => $q->select('id')->from('store_owner_profiles')->whereIn('user_id', (clone $users)->select('id')));
        $unplaced = (clone $stores)->whereNull('barangay_code')->count();
        $bookings = Booking::query()->whereIn('store_id', (clone $stores)->select('id'));
        $this->table(['What', 'Count'], [
            ['Demo users', (clone $users)->count()],
            ...(clone $stores)->selectRaw('application_status, count(*) as total')->groupBy('application_status')->get()
                ->map(fn ($row) => ['Stores '.($row->application_status->value ?? $row->application_status), $row->total])->all(),
            ...(clone $bookings)->selectRaw('status, count(*) as total')->groupBy('status')->get()
                ->map(fn ($row) => ['Bookings '.($row->status->value ?? $row->status), $row->total])->all(),
            ['Ratings', Rating::query()->whereIn('booking_id', (clone $bookings)->select('id'))->count()],
            ['Credit purchases confirmed', StoreCreditPurchase::query()->whereIn('store_id', (clone $stores)->select('id'))->where('status', 'confirmed')->count()],
        ]);
        if ($unplaced > 0) {
            $this->warn("{$unplaced} demo stores have no barangay code. Run php artisan stores:locate --all.");
        }
        if ($this->refusals !== []) {
            arsort($this->refusals);
            $this->line('Steps the system refused (skipped, like a real refusal):');
            foreach (array_slice($this->refusals, 0, 12, true) as $reason => $count) {
                $this->line("  {$count} × {$reason}");
            }
        }
        $owners = (clone $users)->where('role', UserRole::StoreOwner)->whereHas('storeOwnerProfile.currentStore', fn ($q) => $q->whereNotNull('setup_completed_at'))->limit(2)->pluck('email');
        $shoppers = (clone $users)->where('role', UserRole::Shopper)->limit(2)->pluck('email');
        $this->info('Sign in with the password you passed: '.$owners->merge($shoppers)->implode(', '));
    }
}
