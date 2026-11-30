<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreIndexRequest extends FormRequest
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
            /** `listed` stores shoppers can find; `low_credit` and `near_full` are listed stores that need the owner's attention. */
            'filter' => ['sometimes', Rule::in(['all', 'listed', 'not_listed', 'low_credit', 'near_full'])],
            /** Exact city, as listed by `/admin/stores/cities`. */
            'city' => ['sometimes', 'string', 'max:120'],
            /** Part of the store name or the owner's name. */
            'search' => ['sometimes', 'string', 'max:100'],
            /** Defaults to `name`. `credits` puts the fewest credits first; `bookings` the most bookings first. */
            'sort' => ['sometimes', Rule::in(['name', '-name', 'newest', 'oldest', 'credits', 'bookings'])],
            /** Store ids joined by commas, to export only the picked rows. */
            'ids' => ['sometimes', 'string', 'max:2000', 'regex:/^\d+(,\d+)*$/'],
        ];
    }

    /** @return list<int> */
    public function ids(): array
    {
        return $this->filled('ids') ? array_map('intval', explode(',', (string) $this->validated('ids'))) : [];
    }
}
