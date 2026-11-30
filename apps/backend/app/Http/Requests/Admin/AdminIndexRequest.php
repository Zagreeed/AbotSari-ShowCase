<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdminIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'status' => ['sometimes', 'string', 'max:40'],
            // Audit lists: whose events (system means no actor).
            'role' => ['sometimes', Rule::in(['administrator', 'store_owner', 'shopper', 'system'])],
            // Audit lists: comma-separated action prefixes, any of which may match.
            'type' => ['sometimes', 'string', 'max:300', 'regex:/[^,\s]/'],
            // Audit lists: refused means anything but success (failure, failed, refused).
            'outcome' => ['sometimes', Rule::in(['success', 'refused'])],
            'store_id' => ['sometimes', 'integer', 'min:1'],
            'user_id' => ['sometimes', 'integer', 'min:1'],
            'search' => ['sometimes', 'string', 'max:100'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
            'sort' => ['sometimes', Rule::in(['newest', 'oldest', 'name', '-name', 'status', '-status'])],
        ];
    }
}
