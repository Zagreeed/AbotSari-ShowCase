<?php

namespace App\Http\Requests\Booking;

use App\Enums\PaymentMethod;
use App\Http\Requests\Booking\Concerns\RejectsClientPricedReimbursement;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
class ReimbursementReferenceRequest extends FormRequest
{
    use RejectsClientPricedReimbursement;
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'payment_method' => is_string($this->input('payment_method')) ? strtolower(trim($this->input('payment_method'))) : $this->input('payment_method'),
            'external_reference' => is_string($this->input('external_reference')) ? trim($this->input('external_reference')) : $this->input('external_reference'),
        ]);
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'payment_method' => ['required', Rule::in(PaymentMethod::digitalValues())],
            'external_reference' => ['required', 'string', 'max:150'],
            'proof' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=320,min_height=240,max_width=6000,max_height=6000'],
        ];
    }
}
