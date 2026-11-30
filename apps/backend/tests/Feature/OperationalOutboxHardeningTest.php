<?php

use App\Actions\Notification\DispatchNotificationOutbox;
use App\Contracts\PrivateFileStore;
use App\Contracts\PushGateway;
use App\Enums\DeliveryStatus;
use App\Enums\OutboxStatus;
use App\Exceptions\PrivateFileOperationException;
use App\Models\Device;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\OutboxEvent;
use App\Models\User;
use App\Support\PushResult;
use App\Support\StoredPrivateFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

uses(RefreshDatabase::class);

it('dead-letters terminal private-file cleanup immediately and retries sanitized transient codes', function (bool $retryable, OutboxStatus $expected) {
    $files = new class($retryable) implements PrivateFileStore
    {
        public function __construct(private bool $retryable) {}

        public function store(string $bytes, string $directory, string $extension, string $classification, array $metadata = []): StoredPrivateFile
        {
            return new StoredPrivateFile('local', 'unused');
        }

        public function exists(string $driver, string $path, array $metadata = []): bool
        {
            return false;
        }

        public function readStream(string $driver, string $path, array $metadata = []): mixed
        {
            return false;
        }

        public function delete(string $driver, string $path, array $metadata = []): bool
        {
            throw new PrivateFileOperationException($this->retryable ? 'provider_unavailable' : 'provider_request_rejected', $this->retryable);
        }

        public function readiness(?string $driver = null): array
        {
            return ['component' => 'private_files', 'status' => 'ready', 'reason_code' => 'test'];
        }

        public function supports(string $driver): bool
        {
            return true;
        }
    };
    app()->instance(PrivateFileStore::class, $files);
    $event = OutboxEvent::query()->create([
        'aggregate_type' => 'private_file',
        'aggregate_id' => null,
        'event_type' => 'private_file.delete',
        'payload' => ['locator' => ['driver' => 'cloudinary', 'path' => 'safe-id', 'metadata' => ['asset_id' => 'immutable']]],
        'available_at' => now(),
    ]);

    app(DispatchNotificationOutbox::class)->handle($event->id);

    expect($event->fresh()->status)->toBe($expected)
        ->and($event->fresh()->attempts)->toBe(1)
        ->and($event->fresh()->last_error)->toBe($retryable ? 'provider_unavailable' : 'provider_request_rejected');
})->with([
    'terminal' => [false, OutboxStatus::DeadLetter],
    'retryable' => [true, OutboxStatus::Failed],
]);

it('recovers stale processing events and dead-letters exhausted retries with sanitized errors', function () {
    $event = OutboxEvent::create([
        'aggregate_type' => 'private_file', 'aggregate_id' => 1,
        'event_type' => 'private_file.delete', 'payload' => ['disk' => 'missing', 'path' => 'secret/token-value'],
        'status' => OutboxStatus::Processing, 'attempts' => 7,
        'available_at' => now()->subHour(), 'processing_started_at' => now()->subHour(),
    ]);

    app(DispatchNotificationOutbox::class)->handleDue();

    $event = $event->fresh();
    expect($event->status)->toBe(OutboxStatus::DeadLetter)
        ->and(str_contains((string) $event->last_error, 'token-value'))->toBeFalse()
        ->and($event->dead_lettered_at)->not->toBeNull();
});

it('recovers a stale push lease beyond eight event attempts and continues delivery', function () {
    $user = User::factory()->create();
    Device::create([
        'user_id' => $user->id,
        'platform' => 'android',
        'push_token' => 'stale-push-lease',
        'push_token_hash' => hash('sha256', 'stale-push-lease'),
    ]);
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
        'status' => OutboxStatus::Processing,
        'attempts' => 8,
        'available_at' => now()->subHour(),
        'processing_started_at' => now()->subHour(),
    ]);
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturn(PushResult::sent());
    app()->instance(PushGateway::class, $gateway);

    app(DispatchNotificationOutbox::class)->handleDue();

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed)
        ->and($event->fresh()->attempts)->toBe(9)
        ->and(NotificationDelivery::firstOrFail()->status)->toBe(DeliveryStatus::Sent);
});

it('allows an operator to retry a dead-letter event', function () {
    $event = OutboxEvent::create([
        'aggregate_type' => 'notification', 'aggregate_id' => 1,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => 999],
        'status' => OutboxStatus::DeadLetter, 'attempts' => 8,
        'available_at' => now(), 'dead_lettered_at' => now(), 'last_error' => 'sanitized',
    ]);

    $this->artisan('outbox:retry', ['id' => $event->id])->assertSuccessful();

    $event = $event->fresh();
    expect($event->status)->toBe(OutboxStatus::Pending)
        ->and($event->attempts)->toBe(0)
        ->and($event->dead_lettered_at)->toBeNull();
});

it('does not overwrite a worker completion that wins after stale-event selection', function () {
    $event = OutboxEvent::create([
        'aggregate_type' => 'notification', 'aggregate_id' => 1,
        'event_type' => 'notification.push', 'payload' => ['notification_id' => 999],
        'status' => OutboxStatus::Processing, 'attempts' => 1,
        'available_at' => now()->subHour(), 'processing_started_at' => now()->subHour(),
    ]);
    $eventName = 'eloquent.retrieved: '.OutboxEvent::class;

    Event::listen($eventName, function (OutboxEvent $selected) use ($event): void {
        if ($selected->id !== $event->id) {
            return;
        }

        DB::table('outbox_events')->where('id', $event->id)->update([
            'status' => OutboxStatus::Processed->value,
            'processed_at' => now(),
            'processing_started_at' => null,
        ]);
    });

    try {
        app(DispatchNotificationOutbox::class)->handleDue(0);
    } finally {
        Event::forget($eventName);
    }

    expect($event->fresh()->status)->toBe(OutboxStatus::Processed);
});

it('does not let an older worker complete or fail a newer processing lease', function (string $outcome) {
    $user = User::factory()->create();
    Device::create([
        'user_id' => $user->id,
        'platform' => 'android',
        'push_token' => "lease-race-{$outcome}",
        'push_token_hash' => hash('sha256', "lease-race-{$outcome}"),
        'last_seen_at' => now(),
    ]);
    $notification = Notification::create([
        'recipient_user_id' => $user->id,
        'type' => 'booking.completed',
        'title' => 'Booking completed',
        'message' => 'Your parcel was released.',
    ]);
    $event = OutboxEvent::create([
        'aggregate_type' => Notification::class,
        'aggregate_id' => $notification->id,
        'event_type' => 'notification.push',
        'deduplication_key' => "notification:{$notification->id}:push",
        'payload' => ['notification_id' => $notification->id],
        'available_at' => now(),
    ]);
    $newLease = now()->addMinute()->startOfSecond();
    $gateway = Mockery::mock(PushGateway::class);
    $gateway->shouldReceive('send')->once()->andReturnUsing(function () use ($event, $newLease, $outcome): PushResult {
        DB::table('outbox_events')->where('id', $event->id)->update([
            'status' => OutboxStatus::Processing->value,
            'processing_started_at' => $newLease,
        ]);

        return $outcome === 'complete' ? PushResult::sent() : PushResult::transient('timeout');
    });
    app()->instance(PushGateway::class, $gateway);

    app(DispatchNotificationOutbox::class)->handle($event->id);

    $event = $event->fresh();
    expect($event->status)->toBe(OutboxStatus::Processing)
        ->and($event->processing_started_at->equalTo($newLease))->toBeTrue();
})->with(['complete', 'fail']);
