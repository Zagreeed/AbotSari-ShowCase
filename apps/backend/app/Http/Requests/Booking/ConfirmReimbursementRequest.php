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
class ConfirmReimbursementRequest extends FormRequest
{
    use RejectsClientPricedReimbursement;
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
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
            'payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'external_reference' => [
                Rule::requiredIf(in_array($this->input('payment_method'), PaymentMethod::digitalValues(), true)),
                Rule::prohibitedIf($this->input('payment_method') === PaymentMethod::Cash->value),
                'nullable',
                'string',
                'max:150',
            ],
        ];
    }
}
