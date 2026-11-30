<?php

namespace App\Http\Requests\Booking;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
class ReceiveParcelRequest extends FormRequest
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
        return ['Idempotency-Key' => $this->idempotencyRules(), 'receipt_photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=320,min_height=240,max_width=6000,max_height=6000']];
    }
}
