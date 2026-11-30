<?php

namespace App\Services\Payment;

use App\Enums\CourierSettlementEventType;
use App\Models\CourierSettlement;
use App\Models\CourierSettlementEvent;
use App\Models\User;
use App\Services\Files\PrivateImageStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;

final class CourierSettlementEvidence
{
    public function __construct(private readonly PrivateImageStorage $images) {}

    public function stage(?UploadedFile $image): ?StagedPrivateUpload
    {
        return $image ? StagedPrivateUpload::image($this->images, $image, 'courier-settlement-evidence') : null;
    }

    public function append(CourierSettlement $settlement, CourierSettlementEventType $type, ?User $actor, ?string $reason, ?StagedPrivateUpload $stagedEvidence): CourierSettlementEvent
    {
        $file = $stagedEvidence?->persist($actor?->id);

        return $settlement->events()->create([
            'event_type' => $type,
            'actor_user_id' => $actor?->id,
            'reason' => $reason,
            'private_file_id' => $file?->id,
            'occurred_at' => now(),
        ]);
    }
}
