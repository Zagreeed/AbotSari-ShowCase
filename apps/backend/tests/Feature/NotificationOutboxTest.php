<?php

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Actions\Support\RecordBookingActivity;
use App\Contracts\PrivateFileStore;
use App\Contracts\PushGateway;
use App\Data\Account\RegisterDeviceData;
use App\Enums\DeliveryStatus;
use App\Enums\OutboxStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Device;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\OutboxEvent;
use App\Models\Store;
use App\Models\User;
use App\Services\Account\AccountService;
use App\Services\Account\DeviceOwnershipLock;
use App\Services\Operations\SanitizeOperationalData;
use App\Support\PushResult;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;

uses(RefreshDatabase::class);

it('keeps reserved notification data authoritative over activity metadata', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->for($store)->create();
    $recipient = User::factory()->create();

    app(RecordBookingActivity::class)->handle(
        $booking,
        null,
        'booking.accepted',
        'pending',
        'active',
        ['booking_id' => 999, 'event' => 'spoofed', 'status' => 'spoofed', 'parcel_id' => 123],
        [['user' => $recipient]],
    );

    expect(Notification::firstOrFail()->data)->toMatchArray([
        'booking_id' => $booking->id,
        'event' => 'booking.accepted',
        'status' => 'active',
        'parcel_id' => 123,
    ]);
});

it('retries transient push failures and revokes permanently invalid devices', function () {
    $user = User::factory()->create();
    $device = Device::create([
        'user_id' => $user->id,
        'platform' => 'android',
        'push_token' => 'invalid-device-token',
        'push_token_hash' => hash('sha256', 'invalid-device-token'),
        'last_seen_at' => now(),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id,
        'type' => 'booking.completed',
        'title' => 'Booking completed',
        'message' => 'Your parcel was released.',
        'data' => ['booking_id' => 99, 'event' => 'booking.completed'],
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class,
        'aggregate_id' => $notification->id,
        'event_type' => 'notification.push',
        'deduplication_key' => "notification:{$notification->id}:push",
        'payload' => ['notification_id' => $notification->id],
        'available_at' => now(),
    ]);

    $transient = Mockery::mock(PushGateway::class);
    $transient->shouldReceive('send')->once()->andReturn(PushResult::transient('timeout'));
    (new DispatchNotificationOutbox($transient, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Failed)
        ->and(NotificationDelivery::first()->status)->toBe(DeliveryStatus::Pending)
        ->and($device->fresh()->revoked_at)->toBeNull();

    $event->update(['available_at' => now()->subMinute()]);
    NotificationDelivery::query()->update(['next_attempt_at' => now()->subSecond()]);
    $permanent = Mockery::mock(PushGateway::class);
    $permanent->shouldReceive('send')->once()->andReturn(PushResult::permanent('UNREGISTERED'));
    (new DispatchNotificationOutbox($permanent, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and(NotificationDelivery::first()->attempts)->toBe(2)
        ->and($device->fresh()->revoked_at)->not->toBeNull();
});

it('records null-driver suppression without claiming a provider send', function () {
    $user = User::factory()->create();
    Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'suppressed-device',
        'push_token_hash' => hash('sha256', 'suppressed-device'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);

    app(DispatchNotificationOutbox::class)->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and(NotificationDelivery::firstOrFail()->status)->toBe(DeliveryStatus::Suppressed)
        ->and(NotificationDelivery::firstOrFail()->sent_at)->toBeNull();
});

it('dead-letters terminal failures without revoking a valid device', function () {
    $user = User::factory()->create();
    $device = Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'valid-device',
        'push_token_hash' => hash('sha256', 'valid-device'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    NotificationDelivery::create([
        'notification_id' => $notification->id,
        'device_id' => $device->id,
        'channel' => 'push',
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturn(PushResult::terminal('invalid_payload'));

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::DeadLetter)
        ->and($event->fresh()->last_error)->toBe('invalid_payload')
        ->and($device->fresh()->revoked_at)->toBeNull();
});

it('does not consume attempts when local throughput defers delivery', function () {
    $user = User::factory()->create();
    Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'deferred-device',
        'push_token_hash' => hash('sha256', 'deferred-device'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturn(PushResult::deferred(30));

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Failed)
        ->and($event->fresh()->attempts)->toBe(0)
        ->and(NotificationDelivery::firstOrFail()->attempts)->toBe(0)
        ->and(NotificationDelivery::firstOrFail()->next_attempt_at)->not->toBeNull();
});

it('rechecks device ownership immediately before invoking the gateway', function () {
    $previous = User::factory()->create();
    $next = User::factory()->create();
    $device = Device::create([
        'user_id' => $previous->id, 'platform' => 'android', 'push_token' => 'race-device',
        'push_token_hash' => hash('sha256', 'race-device'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $previous->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    NotificationDelivery::create([
        'notification_id' => $notification->id,
        'device_id' => $device->id,
        'channel' => 'push',
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldNotReceive('send');
    Event::listen('eloquent.retrieved: '.NotificationDelivery::class, function () use ($device, $next): void {
        $device->update(['user_id' => $next->id]);
    });

    try {
        (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);
    } finally {
        Event::forget('eloquent.retrieved: '.NotificationDelivery::class);
    }

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed);
});

it('respects a delivery next-attempt time without invoking the gateway or completing the event', function () {
    $user = User::factory()->create();
    $device = Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'scheduled-retry-device',
        'push_token_hash' => hash('sha256', 'scheduled-retry-device'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    $dueAt = now()->addMinutes(5)->startOfSecond();
    NotificationDelivery::create([
        'notification_id' => $notification->id, 'device_id' => $device->id, 'channel' => 'push', 'next_attempt_at' => $dueAt,
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldNotReceive('send');

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Failed)
        ->and($event->fresh()->available_at->equalTo($dueAt))->toBeTrue()
        ->and(NotificationDelivery::firstOrFail()->attempts)->toBe(0);
});

it('emits only structured safe delivery evidence', function () {
    Log::spy();
    $user = User::factory()->create();
    Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'log-secret-device-token',
        'push_token_hash' => hash('sha256', 'log-secret-device-token'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed',
        'title' => 'Private title', 'message' => 'https://private.test/secret-file',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturn(PushResult::retryable('provider_unavailable'));

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0))->handle($event->id);

    Log::shouldHaveReceived('info')->with('notification.push.result', Mockery::on(function (array $context): bool {
        $encoded = json_encode($context);

        return array_keys($context) === ['outbox_event_id', 'notification_id', 'delivery_id', 'device_id', 'attempt', 'outcome', 'reason_code', 'http_status_class', 'latency_ms']
            && ! str_contains($encoded, 'log-secret-device-token')
            && ! str_contains($encoded, 'private.test')
            && ! str_contains($encoded, hash('sha256', 'log-secret-device-token'));
    }))->once();
});

it('dead-letters deliveries at both the automated-attempt and retry-window ceilings', function () {
    foreach (['attempts', 'window'] as $ceiling) {
        $user = User::factory()->create();
        $token = "ceiling-{$ceiling}";
        $device = Device::create([
            'user_id' => $user->id, 'platform' => 'android', 'push_token' => $token,
            'push_token_hash' => hash('sha256', $token),
        ]);
        $notification = Notification::create([
            'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
        ]);
        $event = OutboxEvent::create([
            'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
            'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
        ]);
        $delivery = NotificationDelivery::create([
            'notification_id' => $notification->id,
            'device_id' => $device->id,
            'channel' => 'push',
            'attempts' => $ceiling === 'attempts' ? 8 : 0,
        ]);
        if ($ceiling === 'window') {
            $delivery->forceFill(['created_at' => now()->subMinutes(61)])->save();
        }
        $gateway = Mockery::mock(PushGateway::class);
        $gateway->shouldNotReceive('send');

        (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

        expect($event->fresh()->status)->toBe(OutboxStatus::DeadLetter)
            ->and($event->fresh()->last_error)->toBe('delivery_retry_exhausted')
            ->and($delivery->fresh()->status)->toBe(DeliveryStatus::Failed);
    }
});

it('retries only eligible devices after mixed multi-device outcomes', function () {
    $user = User::factory()->create();
    $first = Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'mixed-first',
        'push_token_hash' => hash('sha256', 'mixed-first'),
    ]);
    $second = Device::create([
        'user_id' => $user->id, 'platform' => 'android', 'push_token' => 'mixed-second',
        'push_token_hash' => hash('sha256', 'mixed-second'),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id, 'type' => 'booking.completed', 'title' => 'Done', 'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class, 'aggregate_id' => $notification->id,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => $notification->id], 'available_at' => now(),
    ]);
    $gateway = new class($first->id, $second->id) implements PushGateway
    {
        /** @var array<int, int> */
        public array $calls = [];

        public function __construct(private int $firstId, private int $secondId) {}

        public function send(Device $device, Notification $notification): PushResult
        {
            $this->calls[$device->id] = ($this->calls[$device->id] ?? 0) + 1;

            return $device->id === $this->firstId || $this->calls[$this->secondId] > 1
                ? PushResult::sent()
                : PushResult::retryable('provider_unavailable');
        }
    };
    $dispatcher = new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0);

    $dispatcher->handle($event->id);
    $event->update(['available_at' => now()->subSecond()]);
    NotificationDelivery::query()->where('device_id', $second->id)->update(['next_attempt_at' => now()->subSecond()]);
    $dispatcher->handle($event->id);

    expect($gateway->calls)->toBe([$first->id => 1, $second->id => 2])
        ->and($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and(NotificationDelivery::query()->where('device_id', $first->id)->firstOrFail()->attempts)->toBe(1)
        ->and(NotificationDelivery::query()->where('device_id', $second->id)->firstOrFail()->attempts)->toBe(2);
});

function multiDevicePushFixture(array $tokens): array
{
    $user = User::factory()->create();
    $devices = collect($tokens)->map(fn (string $token): Device => Device::create([
        'user_id' => $user->id,
        'platform' => 'android',
        'push_token' => $token,
        'push_token_hash' => hash('sha256', $token),
    ]));
    $notification = Notification::create([
        'recipient_user_id' => $user->id,
        'type' => 'booking.completed',
        'title' => 'Done',
        'message' => 'Done.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class,
        'aggregate_id' => $notification->id,
        'event_type' => 'notification.push',
        'payload' => ['notification_id' => $notification->id],
        'available_at' => now(),
    ]);

    return [$devices, $notification, $event];
}

it('continues after a terminal delivery and sends every other eligible device', function () {
    [$devices, , $event] = multiDevicePushFixture(['terminal-first', 'sent-second']);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->twice()->andReturn(PushResult::terminal('invalid_payload'), PushResult::sent());

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::DeadLetter)
        ->and(NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Failed)
        ->and(NotificationDelivery::query()->where('device_id', $devices[1]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('keeps terminal plus retryable work pending then dead-letters after the retry succeeds', function () {
    [$devices, , $event] = multiDevicePushFixture(['persistent-terminal', 'eventual-success']);
    $gateway = new class($devices[0]->id) implements PushGateway
    {
        public array $calls = [];

        public function __construct(private int $terminalId) {}

        public function send(Device $device, Notification $notification): PushResult
        {
            $this->calls[$device->id] = ($this->calls[$device->id] ?? 0) + 1;

            return $device->id === $this->terminalId
                ? PushResult::terminal('invalid_payload')
                : ($this->calls[$device->id] === 1 ? PushResult::retryable('provider_unavailable') : PushResult::sent());
        }
    };
    $dispatcher = new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class), fn (): int => 0);

    $dispatcher->handle($event->id);
    expect($event->fresh()->status)->toBe(OutboxStatus::Failed);
    $event->update(['available_at' => now()->subSecond()]);
    NotificationDelivery::query()->where('device_id', $devices[1]->id)->update(['next_attempt_at' => now()->subSecond()]);
    $dispatcher->handle($event->id);

    expect($gateway->calls)->toBe([$devices[0]->id => 1, $devices[1]->id => 2])
        ->and($event->fresh()->status)->toBe(OutboxStatus::DeadLetter)
        ->and(NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Failed)
        ->and(NotificationDelivery::query()->where('device_id', $devices[1]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('continues after retry exhaustion and sends another eligible device', function () {
    [$devices, $notification, $event] = multiDevicePushFixture(['exhausted-first', 'eligible-second']);
    NotificationDelivery::create([
        'notification_id' => $notification->id,
        'device_id' => $devices[0]->id,
        'channel' => 'push',
        'attempts' => 8,
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->withArgs(fn (Device $device): bool => $device->is($devices[1]))->andReturn(PushResult::sent());

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::DeadLetter)
        ->and(NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail()->last_error)->toBe('delivery_retry_exhausted')
        ->and(NotificationDelivery::query()->where('device_id', $devices[1]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('processes eligible push delivery beyond the eighth event pass', function () {
    [, , $event] = multiDevicePushFixture(['ninth-event-pass']);
    $event->update(['attempts' => 8, 'status' => OutboxStatus::Failed, 'available_at' => now()->subSecond()]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturn(PushResult::sent());

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and($event->fresh()->attempts)->toBe(9);
});

it('continues after local deferral and preserves a counted pass when another device sends', function () {
    [$devices, , $event] = multiDevicePushFixture(['deferred-first', 'sent-after-deferral']);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->twice()->andReturn(PushResult::deferred(30), PushResult::sent());

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    $deferredDelivery = NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail();
    expect($event->fresh()->status)->toBe(OutboxStatus::Failed)
        ->and($event->fresh()->attempts)->toBe(1)
        ->and($event->fresh()->available_at->equalTo($deferredDelivery->next_attempt_at))->toBeTrue()
        ->and($deferredDelivery->attempts)->toBe(0)
        ->and(NotificationDelivery::query()->where('device_id', $devices[1]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('defers a contended device without an attempt and continues with other devices', function () {
    [$devices, , $event] = multiDevicePushFixture(['locked-first', 'sent-despite-lock']);
    $coordinator = app(DeviceOwnershipLock::class);
    $lock = Cache::lock($coordinator->key($devices[0]->push_token_hash), $coordinator->leaseSeconds());
    expect($lock->get())->toBeTrue();
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->withArgs(fn (Device $device): bool => $device->is($devices[1]))->andReturn(PushResult::sent());

    try {
        (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);
    } finally {
        $lock->release();
    }

    $deferredDelivery = NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail();
    expect($event->fresh()->status)->toBe(OutboxStatus::Failed)
        ->and($event->fresh()->attempts)->toBe(1)
        ->and($event->fresh()->available_at->equalTo($deferredDelivery->next_attempt_at))->toBeTrue()
        ->and($deferredDelivery->attempts)->toBe(0)
        ->and($deferredDelivery->last_error)->toBe('device_ownership_busy');
});

it('holds the shared ownership lock throughout the provider send', function () {
    [$devices, , $event] = multiDevicePushFixture(['provider-lock-held']);
    $coordinator = app(DeviceOwnershipLock::class);
    $gateway = new class($coordinator) implements PushGateway
    {
        public bool $lockWasHeld = false;

        public function __construct(private DeviceOwnershipLock $coordinator) {}

        public function send(Device $device, Notification $notification): PushResult
        {
            $competing = Cache::lock($this->coordinator->key($device->push_token_hash), $this->coordinator->leaseSeconds());
            $acquired = $competing->get();
            $this->lockWasHeld = ! $acquired;
            if ($acquired) {
                $competing->release();
            }

            return PushResult::sent();
        }
    };

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($gateway->lockWasHeld)->toBeTrue()
        ->and($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and(NotificationDelivery::query()->where('device_id', $devices[0]->id)->firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('rejects transfer while dispatch owns the lock and leaves ownership unchanged', function () {
    [$devices, $notification, $event] = multiDevicePushFixture(['dispatch-wins']);
    $next = User::factory()->create();
    $service = app(AccountService::class);
    $gateway = new class($service, $next) implements PushGateway
    {
        public ?string $errorCode = null;

        public function __construct(private AccountService $service, private User $next) {}

        public function send(Device $device, Notification $notification): PushResult
        {
            try {
                $this->service->registerDevice($this->next, new RegisterDeviceData('ios', $device->push_token, 'Transferred'));
            } catch (BusinessRuleException $exception) {
                $this->errorCode = $exception->errorCode;
            }

            return PushResult::sent();
        }
    };

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($gateway->errorCode)->toBe('DEVICE_REGISTRATION_BUSY')
        ->and($devices[0]->fresh()->user_id)->toBe($notification->recipient_user_id)
        ->and($event->fresh()->status)->toBe(OutboxStatus::Processed);
});

it('does not send when device transfer wins before dispatch acquires ownership', function () {
    [$devices, , $event] = multiDevicePushFixture(['transfer-before-dispatch']);
    $next = User::factory()->create();
    app(AccountService::class)->registerDevice(
        $next,
        new RegisterDeviceData('ios', $devices[0]->push_token, 'Transferred'),
    );
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldNotReceive('send');

    (new DispatchNotificationOutbox($gateway, app(SanitizeOperationalData::class), app(PrivateFileStore::class)))->handle($event->id);

    expect($devices[0]->fresh()->user_id)->toBe($next->id)
        ->and($event->fresh()->status)->toBe(OutboxStatus::Processed);
});
