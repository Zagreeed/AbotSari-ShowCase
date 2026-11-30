<?php

namespace App\Http\Requests\Booking;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
class ReasonRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $reason = is_string($this->input('reason')) ? trim(preg_replace('/[\x00-\x1F\x7F]/u', '', $this->input('reason')) ?? '') : $this->input('reason');
        $this->merge(['reason' => $reason]);
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return ['Idempotency-Key' => $this->idempotencyRules(), 'reason' => ['required', 'string', 'min:3', 'max:500']];
    }
}
