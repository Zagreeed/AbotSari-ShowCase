<?php

namespace App\Http\Requests\Payment;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this adjustment proposal.', required: true, type: 'string', infer: false)]
final class ProposeActualCodAdjustmentRequest extends FormRequest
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
            'actual_cod_amount' => ['required', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'revised_digital_cod_amount' => ['required', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'revised_cash_cod_amount' => ['required', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
            'evidence' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ];
    }
}
