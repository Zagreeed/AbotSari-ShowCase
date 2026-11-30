<?php

namespace App\Http\Requests\CourierSettlement;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
final class CourierSettlementPaymentRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    private const SERVER_OWNED = ['funding_source', 'expected_cod_amount', 'effective_cod_amount', 'currency', 'approved_adjustment_id', 'source_key'];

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
            'notes' => ['nullable', 'string', 'max:1000'],
            'evidence' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            foreach (self::SERVER_OWNED as $field) {
                if ($this->exists($field)) {
                    $validator->errors()->add($field, "The {$field} field is server-owned and must be omitted.");
                }
            }
        }];
    }
}
