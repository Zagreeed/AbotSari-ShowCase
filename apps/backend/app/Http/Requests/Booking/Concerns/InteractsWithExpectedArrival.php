<?php

namespace App\Http\Requests\Booking\Concerns;

use Carbon\CarbonImmutable;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A Pre-Scheduled parcel carries the courier's estimated arrival window as two calendar dates in
 * Philippine time. Shared by booking creation and the quote so both answer identically.
 */
trait InteractsWithExpectedArrival
{
    /** @return array<string, mixed> */
    protected function expectedArrivalRules(bool $preScheduled): array
    {
        $today = CarbonImmutable::now('Asia/Manila')->startOfDay();
        $presence = [Rule::requiredIf($preScheduled), Rule::prohibitedIf(! $preScheduled)];

        return [
            'parcels.*.expected_from' => [...$presence, 'date_format:Y-m-d', 'after_or_equal:'.$today->toDateString()],
            'parcels.*.expected_until' => [
                ...$presence, 'date_format:Y-m-d', 'after_or_equal:parcels.*.expected_from',
                'before_or_equal:'.$today->addDays((int) config('booking.scheduled_horizon_days'))->toDateString(),
            ],
        ];
    }

    /** @param array<string, mixed> $parcel */
    protected function validateExpectedArrivalWindow(Validator $validator, int|string $index, array $parcel): void
    {
        $from = $parcel['expected_from'] ?? null;
        $until = $parcel['expected_until'] ?? null;
        if (! is_string($from) || ! is_string($until)
            || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $until)) {
            return;
        }
        $maximum = (int) config('booking.expected_window_max_days');
        if (CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($until), false) > $maximum) {
            $validator->errors()->add("parcels.{$index}.expected_until", "The expected arrival window cannot be longer than {$maximum} days.");
        }
    }
}
