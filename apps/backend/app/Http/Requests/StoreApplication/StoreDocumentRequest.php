<?php

namespace App\Http\Requests\StoreApplication;

use App\Enums\DocumentType;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\BodyParameter;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this upload.', required: true, type: 'string', infer: false)]
#[BodyParameter('document', 'Required binary image. Accepted formats: JPG/JPEG (image/jpeg), PNG (image/png), and WebP (image/webp). Maximum size: 5 MiB (5,242,880 bytes).', required: true)]
class StoreDocumentRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        $store = $this->user()?->storeOwnerProfile?->currentStore;

        return $store !== null && $this->user()?->can('updateApplication', $store) === true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('document_type'))) {
            $this->merge(['document_type' => strtolower(trim($this->input('document_type')))]);
        }
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'document_type' => ['required', Rule::enum(DocumentType::class)],
            'document' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'expires_on' => ['sometimes', 'nullable', 'date', 'after:today'],
        ];
    }
}
