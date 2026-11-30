<?php

namespace App\Http\Requests\Admin;

class StoreAnalyticsExportRequest extends AdminAnalyticsRequest
{
    public const SECTIONS = ['bookings', 'fees', 'credits', 'ratings', 'owner'];

    public function rules(): array
    {
        return [
            ...parent::rules(),
            /** Sheets to include, joined by commas: bookings, fees, credits, ratings, and `owner` for the owner's name and contact (leave it out for anything shared outside head office). */
            'sections' => ['required', 'string', 'max:60', function (string $attribute, mixed $value, \Closure $fail): void {
                $sections = explode(',', (string) $value);
                if (array_diff($sections, self::SECTIONS) !== []) {
                    $fail('The sections may only be bookings, fees, credits, ratings and owner.');
                } elseif (array_diff($sections, ['owner']) === []) {
                    $fail('Pick at least one of bookings, fees, credits or ratings.');
                }
            }],
        ];
    }

    public function includes(string $section): bool
    {
        return in_array($section, explode(',', (string) $this->validated('sections')), true);
    }
}
