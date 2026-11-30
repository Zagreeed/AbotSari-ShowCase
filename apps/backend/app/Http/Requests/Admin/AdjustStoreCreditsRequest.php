<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdjustStoreCreditsRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return true;
    }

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
            /** Parcel credits to add, 1 to 500 at a time. */
            'credits' => ['required', 'integer', 'min:1', 'max:500'],
            'why' => ['required', Rule::in(['goodwill', 'fix_mistake', 'promotion'])],
            /** Kept in the audit log and shown to the owner. */
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }
}
