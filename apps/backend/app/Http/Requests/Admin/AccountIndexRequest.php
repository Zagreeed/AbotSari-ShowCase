<?php

namespace App\Http\Requests\Admin;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AccountIndexRequest extends FormRequest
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
            'role' => ['sometimes', Rule::enum(UserRole::class)],
            /** `cod_overdue`: shoppers whose Deferred COD repayment date has passed. */
            'filter' => ['sometimes', Rule::in(['all', 'active', 'not_verified', 'deactivated', 'cod_overdue'])],
            /** Part of the name or email. */
            'search' => ['sometimes', 'string', 'max:100'],
            /** Defaults to `newest` (latest sign-up first). */
            'sort' => ['sometimes', Rule::in(['newest', 'oldest', 'name', '-name'])],
            /** Account ids joined by commas, to export only the picked rows. */
            'ids' => ['sometimes', 'string', 'max:2000', 'regex:/^\d+(,\d+)*$/'],
        ];
    }

    /** @return list<int> */
    public function ids(): array
    {
        return $this->filled('ids') ? array_map('intval', explode(',', (string) $this->validated('ids'))) : [];
    }
}
