<?php

namespace App\Http\Requests\Booking;

use App\Enums\DeferredCodStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class DeferredCodIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return [
            'status' => ['sometimes', Rule::enum(DeferredCodStatus::class)],
            'overdue' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
