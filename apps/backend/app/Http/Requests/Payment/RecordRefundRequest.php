<?php

namespace App\Http\Requests\Payment;

use App\Enums\PaymentMethod;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this refund settlement.', required: true, type: 'string', infer: false)]
final class RecordRefundRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        $this->merge(['external_reference' => $this->filled('external_reference') ? trim((string) $this->input('external_reference')) : null]);
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'external_reference' => ['nullable', 'string', 'max:150', Rule::requiredIf(fn (): bool => $this->input('payment_method') !== PaymentMethod::Cash->value && ! $this->hasFile('proof'))],
            'proof' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'allocations' => ['required', 'array', 'min:1'],
            'allocations.*.payment_obligation_id' => ['required', 'integer', 'min:1', 'distinct:strict'],
            'allocations.*.amount' => ['required', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
        ];
    }
}
