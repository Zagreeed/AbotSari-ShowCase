<?php

namespace App\Http\Requests\Credit;

use Illuminate\Foundation\Http\FormRequest;

class CreditHistoryIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return [
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
