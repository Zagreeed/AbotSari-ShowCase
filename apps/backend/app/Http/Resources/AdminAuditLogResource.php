<?php

namespace App\Http\Resources;

use App\Models\CreditPlan;
use App\Models\PricingPolicy;
use App\Models\ShopperProfile;
use App\Models\Store;
use App\Models\StoreOwnerProfile;
use App\Models\User;
use App\Services\Operations\SanitizeOperationalData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Resources\MissingValue;

class AdminAuditLogResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     actor: array{id: int, role: string, name: string}|null|MissingValue,
     *     subject_type: string|null,
     *     subject_id: int|null,
     *     subject_label: string|null,
     *     action: string,
     *     outcome: string,
     *     metadata: array<array-key, mixed>|null,
     *     occurred_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'actor' => $this->whenLoaded('actor', fn (): ?array => $this->actor ? [
                'id' => (int) $this->actor->id,
                'role' => $this->actor->role->value,
                'name' => $this->actor->name,
            ] : null),
            'subject_type' => $this->subject_type === null ? null : class_basename($this->subject_type),
            'subject_id' => $this->subject_id ? (int) $this->subject_id : null,
            // A readable name for what the event touched; null when the type has none or the row is gone.
            'subject_label' => $this->relationLoaded('subject') ? $this->label($this->subject) : null,
            'action' => $this->action,
            'outcome' => $this->outcome,
            'metadata' => app(SanitizeOperationalData::class)->metadata($this->metadata),
            'occurred_at' => $this->occurred_at?->toIso8601String(),
        ];
    }

    private function label(mixed $subject): ?string
    {
        return match (true) {
            $subject instanceof Store, $subject instanceof CreditPlan => $subject->name,
            $subject instanceof User => $subject->name,
            $subject instanceof StoreOwnerProfile, $subject instanceof ShopperProfile => $subject->user?->name,
            $subject instanceof PricingPolicy => "Version {$subject->version}",
            default => null,
        };
    }
}
