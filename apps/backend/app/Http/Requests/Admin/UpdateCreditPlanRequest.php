<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCreditPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'code' => ['prohibited'],
            'name' => ['sometimes', 'string', 'max:100'],
            'parcel_credits' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'price' => ['sometimes', 'decimal:0,2', 'min:0'],
            'currency' => ['sometimes', Rule::in(['PHP'])],
            'is_active' => ['prohibited'],
        ];
    }
}
