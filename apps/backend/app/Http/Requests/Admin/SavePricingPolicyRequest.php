<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying a pricing policy save.', required: true, type: 'string', infer: false)]
class SavePricingPolicyRequest extends PreviewPricingPolicyRequest
{
    use RequiresIdempotencyKey;

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        if (is_string($this->input('reason'))) {
            $this->merge(['reason' => trim($this->input('reason'))]);
        }
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            ...parent::rules(),
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }
}
