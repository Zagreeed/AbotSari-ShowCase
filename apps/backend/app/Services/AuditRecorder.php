<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

final class AuditRecorder
{
    /** @param array<string, mixed> $metadata */
    public function record(?User $actor, ?Model $subject, string $action, string $outcome = 'success', array $metadata = [], ?Request $request = null): AuditLog
    {
        return AuditLog::create([
            'actor_user_id' => $actor?->id,
            'subject_type' => $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'action' => $action,
            'outcome' => $outcome,
            'request_id' => $request?->header('X-Request-Id'),
            'metadata' => $metadata ?: null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'occurred_at' => now(),
        ]);
    }
}
