<?php

namespace App\Services\Admin;

use App\Actions\Notification\CreateNotification;
use App\Models\AuditLog;
use App\Models\Store;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AdminActivityRecorder
{
    public function __construct(private readonly CreateNotification $notifications) {}

    public function storeStatus(Store $store, User $actor, string $type, ?string $from, string $to, string $reason): void
    {
        $store->statusHistories()->create([
            'actor_user_id' => $actor->id,
            'status_type' => $type,
            'from_status' => $from,
            'to_status' => $to,
            'reason' => $reason,
            'occurred_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $metadata */
    public function audit(User $actor, object $subject, string $action, array $metadata = []): void
    {
        $request = app()->bound('request') ? request() : null;
        $requestId = $request?->header('X-Request-Id');

        AuditLog::create([
            'actor_user_id' => $actor->id,
            'subject_type' => $subject::class,
            'subject_id' => $subject->id,
            'action' => $action,
            'outcome' => 'success',
            // The column is a uuid: a malformed header must not fail (and roll back) the admin's change.
            'request_id' => is_string($requestId) && Str::isUuid($requestId) ? $requestId : null,
            'metadata' => $metadata ?: null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'occurred_at' => now(),
        ]);
    }

    public function notify(User $recipient, string $type, string $title, string $message, array $data = []): void
    {
        DB::transaction(fn () => $this->notifications->handle($recipient, $type, $title, $message, $data));
    }
}
