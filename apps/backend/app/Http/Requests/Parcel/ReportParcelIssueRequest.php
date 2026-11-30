<?php

namespace App\Http\Requests\Parcel;

use App\Enums\ParcelIssueType;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
final class ReportParcelIssueRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'type' => ['required', Rule::enum(ParcelIssueType::class)],
            /** The reference printed on the parcel the courier presented, when it differs from the booking. */
            'presented_reference' => ['nullable', 'string', 'max:100'],
            'details' => ['required', 'string', 'min:3', 'max:1000'],
            'evidence' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ];
    }
}
