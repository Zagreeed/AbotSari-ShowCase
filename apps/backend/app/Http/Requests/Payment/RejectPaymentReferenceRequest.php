<?php

namespace App\Http\Requests\Payment;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

// The key travels as a header (documented on the controller); it is merged in only to validate it.
#[IgnoreParam('Idempotency-Key', 'body')]
class RejectPaymentReferenceRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        $this->merge(['reason' => trim((string) $this->input('reason'))]);
    }

    public function rules(): array
    {
        return ['Idempotency-Key' => $this->idempotencyRules(), 'reason' => ['required', 'string', 'min:3', 'max:500']];
    }
}
