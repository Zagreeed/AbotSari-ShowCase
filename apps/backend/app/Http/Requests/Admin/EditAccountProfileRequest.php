<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\NormalizesMobileNumber;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The same fields a shopper can change themselves. Email, password and wallets are never edited here. */
class EditAccountProfileRequest extends FormRequest
{
    use NormalizesMobileNumber;
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        $this->merge(['mobile_number' => $this->normalizedMobileNumber($this->input('mobile_number'))]);
        foreach (['first_name', 'last_name', 'reason'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => trim($this->input($field))]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            /** A Philippine mobile number; `09…` is accepted and stored as `+639…`. */
            'mobile_number' => ['required', 'regex:/^\+639\d{9}$/', Rule::unique('users', 'mobile_number')->ignore($this->route('account'))],
            /** Kept in the audit log. */
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }

    /** @return array{first_name: string, last_name: string, mobile_number: string} */
    public function fields(): array
    {
        return $this->safe()->only(['first_name', 'last_name', 'mobile_number']);
    }
}
