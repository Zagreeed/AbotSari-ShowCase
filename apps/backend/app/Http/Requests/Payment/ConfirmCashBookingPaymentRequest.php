<?php

namespace App\Http\Requests\Payment;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
#[IgnoreParam('amount', 'body')]
#[IgnoreParam('currency', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this cash confirmation.', required: true, type: 'string', infer: false)]
final class ConfirmCashBookingPaymentRequest extends FormRequest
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
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'submitted_amount' => ['nullable', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
            'allocations' => ['nullable', 'array', 'min:1'],
            'allocations.*.payment_obligation_id' => ['required', 'integer', 'min:1', 'distinct:strict'],
            'allocations.*.amount' => ['required', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
            'amount' => ['prohibited'],
            'currency' => ['prohibited'],
        ];
    }
}
