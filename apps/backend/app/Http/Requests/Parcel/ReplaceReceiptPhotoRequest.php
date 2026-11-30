<?php

namespace App\Http\Requests\Parcel;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
class ReplaceReceiptPhotoRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return ['Idempotency-Key' => $this->idempotencyRules(), 'receipt_photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120']];
    }
}
