<?php

namespace App\Http\Requests\Admin;

use App\Enums\DisputeResolutionDisposition;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
final class ResolvePaymentDisputeRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->administratorProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'resolution_notes' => ['required', 'string', 'min:5', 'max:4000'],
            'disposition' => ['required', Rule::enum(DisputeResolutionDisposition::class)],
        ];
    }
}
