<?php

namespace App\Http\Requests\Parcel;

use App\Enums\ParcelStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ParcelIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return [
            'status' => ['sometimes', Rule::enum(ParcelStatus::class)],
            'tracking_number' => ['sometimes', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
