<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Illuminate\Foundation\Http\FormRequest;

/** The profile fields head office may correct. Hours, space, fees, wallets and the map pin stay with the owner. */
class EditStoreProfileRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
        foreach (['name', 'address', 'barangay', 'city', 'reason'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => trim($this->input($field))]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'name' => ['required', 'string', 'max:200'],
            /** Street address, without the barangay and city. */
            'address' => ['required', 'string', 'max:2000'],
            'barangay' => ['required', 'string', 'max:100'],
            'city' => ['required', 'string', 'max:100'],
            /** Kept in the audit log. */
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }

    /** @return array{name: string, address: string, barangay: string, city: string} */
    public function fields(): array
    {
        return $this->safe()->only(['name', 'address', 'barangay', 'city']);
    }
}
