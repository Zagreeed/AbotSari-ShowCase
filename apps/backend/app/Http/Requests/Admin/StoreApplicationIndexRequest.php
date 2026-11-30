<?php

namespace App\Http\Requests\Admin;

use App\Enums\StoreApplicationStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreApplicationIndexRequest extends FormRequest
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
            /** One status, or several joined by commas (`approved,rejected`). */
            'status' => ['sometimes', 'string', 'max:120', function (string $attribute, mixed $value, \Closure $fail): void {
                foreach (explode(',', (string) $value) as $status) {
                    if (StoreApplicationStatus::tryFrom(trim($status)) === null) {
                        $fail("The status {$status} is not a store application status.");
                    }
                }
            }],
            /** Exact city, as listed by `/admin/store-applications/cities`. */
            'city' => ['sometimes', 'string', 'max:120'],
            'search' => ['sometimes', 'string', 'max:100'],
            /** `oldest` and `newest` go by submission time; `reviewed` puts the latest decisions first. */
            'sort' => ['sometimes', Rule::in(['oldest', 'newest', 'reviewed'])],
            /** `first`: never sent back for changes. `sent_back`: sent back for changes at least once. */
            'round' => ['sometimes', Rule::in(['first', 'sent_back'])],
        ];
    }

    /** @return list<string> */
    public function statuses(): array
    {
        return $this->filled('status') ? array_map('trim', explode(',', (string) $this->validated('status'))) : [];
    }
}
