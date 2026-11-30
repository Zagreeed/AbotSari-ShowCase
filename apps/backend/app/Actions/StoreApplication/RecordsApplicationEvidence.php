<?php

namespace App\Actions\StoreApplication;

use App\Models\AuditLog;
use App\Models\Store;
use App\Models\User;

trait RecordsApplicationEvidence
{
    private function history(Store $store, User $actor, ?string $from, string $to, ?string $reason = null): void
    {
        $store->statusHistories()->create([
            'actor_user_id' => $actor->id,
            'status_type' => 'application',
            'from_status' => $from,
            'to_status' => $to,
            'reason' => $reason,
            'occurred_at' => now(),
        ]);
    }

    private function audit(Store $store, User $actor, string $action, array $metadata = []): void
    {
        AuditLog::create([
            'actor_user_id' => $actor->id,
            'subject_type' => Store::class,
            'subject_id' => $store->id,
            'action' => $action,
            'outcome' => 'success',
            'metadata' => $metadata,
            'occurred_at' => now(),
        ]);
    }
}
