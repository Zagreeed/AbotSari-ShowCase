<?php

namespace App\Http\Requests\Payment;

use App\Enums\PaymentMethod;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[IgnoreParam('amount', 'body')]
#[IgnoreParam('currency', 'body')]
#[IgnoreParam('pin', 'body')]
#[IgnoreParam('otp', 'body')]
#[IgnoreParam('password', 'body')]
#[IgnoreParam('wallet_secret', 'body')]
#[IgnoreParam('credentials', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this payment submission.', required: true, type: 'string', infer: false)]
class SubmitPaymentReferenceRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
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
            'external_reference' => ['nullable', 'string', 'max:150', 'required_without:proof'],
            'proof' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'required_without:external_reference'],
            'payment_method' => ['nullable', Rule::enum(PaymentMethod::class), Rule::notIn([PaymentMethod::Cash->value])],
            'submitted_amount' => ['nullable', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
            'allocations' => ['nullable', 'array', 'min:1'],
            'allocations.*.payment_obligation_id' => ['required', 'integer', 'min:1', 'distinct:strict'],
            'allocations.*.amount' => ['required', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
            'amount' => ['prohibited'], 'currency' => ['prohibited'],
            'pin' => ['prohibited'], 'otp' => ['prohibited'], 'password' => ['prohibited'],
            'wallet_secret' => ['prohibited'], 'credentials' => ['prohibited'],
        ];
    }
}
