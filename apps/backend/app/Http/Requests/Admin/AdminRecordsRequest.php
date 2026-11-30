<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ScopesAnalytics;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A page of one Analytics record table (bookings, transactions, ratings, credit checkouts) and its
 * export: the filter bar, optional Philippine calendar dates, a search, a sort, and the table's own filters.
 */
abstract class AdminRecordsRequest extends FormRequest
{
    use ScopesAnalytics;

    /** @return list<string> the sorts this table takes; the first is the default */
    abstract protected function sorts(): array;

    /** @return array<string, mixed> the table's own filters */
    abstract protected function filters(): array;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'store_id' => ['sometimes', 'integer', 'min:1'],
            /** A record or booking number, or part of a store's name (ratings: also the comment). */
            'search' => ['sometimes', 'string', 'max:100'],
            /** First Philippine calendar day, inclusive. */
            'from' => ['sometimes', 'date_format:Y-m-d'],
            /** Last Philippine calendar day, inclusive; at most 366 days after `from`. */
            'to' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:from'],
            'sort' => ['sometimes', Rule::in($this->sorts())],
            ...$this->scopeRules(),
            ...$this->filters(),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $this->checkScope($validator);
            if ($validator->errors()->isEmpty() && $this->filled(['from', 'to'])
                && now()->parse($this->validated('from'))->diffInDays(now()->parse($this->validated('to'))) > 365) {
                $validator->errors()->add('to', 'The range may not exceed 366 days.');
            }
        }];
    }

    /** @return array{0: ?CarbonImmutable, 1: ?CarbonImmutable} Manila midnight of `from` and the end of `to`, as UTC instants */
    public function range(): array
    {
        return [
            $this->filled('from') ? CarbonImmutable::parse($this->validated('from'), 'Asia/Manila')->startOfDay()->utc() : null,
            $this->filled('to') ? CarbonImmutable::parse($this->validated('to'), 'Asia/Manila')->endOfDay()->utc() : null,
        ];
    }

    public function sort(): string
    {
        return $this->validated('sort') ?? $this->sorts()[0];
    }

    /** @return list<string> a comma-list filter's items */
    public function listOfField(string $field): array
    {
        return self::listOf($this->validated($field));
    }

    /** A LIKE pattern for `search`, with the wildcards escaped by "!". */
    public function searchPattern(): ?string
    {
        return $this->filled('search') ? '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], (string) $this->validated('search')).'%' : null;
    }
}
