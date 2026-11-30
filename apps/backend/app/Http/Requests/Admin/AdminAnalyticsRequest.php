<?php

namespace App\Http\Requests\Admin;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** `from` and `to` are Philippine calendar dates, inclusive; both default to the last 30 days in Manila. */
class AdminAnalyticsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'from' => $this->input('from') ?? now('Asia/Manila')->subDays(29)->toDateString(),
            'to' => $this->input('to') ?? now('Asia/Manila')->toDateString(),
        ]);
    }

    public function rules(): array
    {
        return ['from' => ['required', 'date_format:Y-m-d'], 'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from']];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            if (now()->parse($this->validated('from'))->diffInDays(now()->parse($this->validated('to'))) > 365) {
                $validator->errors()->add('to', 'The analytics range may not exceed 366 days.');
            }
        }];
    }

    /** @return array{0: CarbonImmutable, 1: CarbonImmutable} the range as UTC instants: Manila midnight to the end of the last Manila day */
    public function range(): array
    {
        return [
            CarbonImmutable::parse($this->validated('from'), 'Asia/Manila')->startOfDay()->utc(),
            CarbonImmutable::parse($this->validated('to'), 'Asia/Manila')->endOfDay()->utc(),
        ];
    }

    /** @return array{from: string, to: string} */
    public function rangeDates(): array
    {
        return [
            'from' => CarbonImmutable::parse($this->validated('from'))->toDateString(),
            'to' => CarbonImmutable::parse($this->validated('to'))->toDateString(),
        ];
    }
}
