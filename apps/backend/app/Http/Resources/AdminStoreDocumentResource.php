<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminStoreDocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'document_type' => $this->document_type->value,
            'review_status' => $this->review_status->value,
            /** @var string|null */
            'review_reason' => $this->review_reason,
            /** Calendar date (Y-m-d), or null when the document never expires. */
            'expires_on' => $this->expires_on?->toDateString(),
            'original_name' => (string) $this->file?->original_name,
            'mime_type' => (string) $this->file?->mime_type,
            'size_bytes' => (int) $this->file?->size_bytes,
        ];
    }
}
