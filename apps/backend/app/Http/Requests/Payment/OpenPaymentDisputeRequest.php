<?php

namespace App\Http\Requests\Payment;

use App\Enums\PaymentTransition;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this dispute opening.', required: true, type: 'string', infer: false)]
final class OpenPaymentDisputeRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null || $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'affected_transition' => ['required', Rule::enum(PaymentTransition::class)],
            'summary' => ['required', 'string', 'min:5', 'max:2000'],
            'parcel_id' => ['nullable', 'integer', 'min:1'],
            'payment_obligation_id' => ['nullable', 'integer', 'min:1'],
            'payment_adjustment_id' => ['nullable', 'integer', 'min:1'],
            'evidence' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($this->exists('courier_settlement_id')) {
                $validator->errors()->add('courier_settlement_id', 'The courier_settlement_id field is server-owned and must be omitted.');
            }
        }];
    }
}
