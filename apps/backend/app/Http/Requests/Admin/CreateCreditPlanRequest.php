<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying credit plan creation.', required: true, type: 'string', infer: false)]
class CreateCreditPlanRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        if (is_string($this->input('code'))) {
            $this->merge(['code' => strtolower(trim($this->input('code')))]);
        }
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'code' => ['required', 'string', 'max:50', 'regex:/^[a-z0-9-]+$/'],
            'name' => ['required', 'string', 'max:100'],
            'parcel_credits' => ['required', 'integer', 'min:1', 'max:1000000'],
            'price' => ['required', 'decimal:0,2', 'min:0'],
            'currency' => ['sometimes', Rule::in(['PHP'])],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
