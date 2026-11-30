<?php

namespace App\Http\Resources;

use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Models\PricingPolicy;
use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Store */
class StoreApplicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $required = array_column(DocumentType::cases(), 'value');
        $present = $this->relationLoaded('documents')
            ? $this->documents->where('review_status', '!=', DocumentReviewStatus::Rejected)->pluck('document_type')->map(fn (DocumentType $type): string => $type->value)->all()
            : [];

        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'barangay' => $this->barangay,
            'city' => $this->city,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'description' => $this->description,
            'status' => $this->application_status->value,
            'remarks' => $this->review_reason,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'required_document_types' => $required,
            'missing_document_types' => array_values(array_diff($required, $present)),
            'documents' => $this->whenLoaded('documents', fn () => $this->documents->map(fn ($document): array => [
                'id' => (int) $document->id,
                'document_type' => $document->document_type->value,
                'review_status' => $document->review_status->value,
                'review_reason' => $document->review_reason,
                'expires_on' => $document->expires_on?->toDateString(),
                'original_name' => $document->file->original_name,
                'mime_type' => $document->file->mime_type,
                'size_bytes' => (int) $document->file->size_bytes,
                'checksum_sha256' => $document->file->checksum_sha256,
                'uploaded_at' => $document->created_at?->toIso8601String(),
            ])->values()),
            'allowed_actions' => $this->allowedActions(),
            'welcome_credits' => $this->welcomeCredits(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** What approval will grant, or once approved what it did grant: a later policy change never rewrites a past grant. */
    private function welcomeCredits(): int
    {
        if ($this->application_status === StoreApplicationStatus::Approved) {
            return (int) $this->creditLedgerEntries()->where('source_key', "welcome-grant:{$this->id}")->value('delta');
        }

        return PricingPolicy::current()->welcome_credits;
    }

    private function allowedActions(): array
    {
        return match ($this->application_status) {
            StoreApplicationStatus::Draft, StoreApplicationStatus::Rejected, StoreApplicationStatus::ChangesRequested => ['update', 'upload_document', 'delete_document', 'submit'],
            StoreApplicationStatus::PendingReview => ['withdraw'],
            default => [],
        };
    }
}
