<?php

namespace App\Http\Requests\Booking;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BookingIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null || $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return ['status' => ['nullable', Rule::enum(BookingStatus::class)], 'booking_type' => ['nullable', Rule::enum(BookingType::class)], 'exclude_booking_type' => ['nullable', Rule::enum(BookingType::class)], 'from' => ['nullable', 'date'], 'to' => ['nullable', 'date', 'after_or_equal:from'], 'per_page' => ['nullable', 'integer', 'between:1,100'], 'scope' => ['nullable', Rule::in(['current', 'history'])], 'sort' => ['nullable', Rule::in(['newest', 'oldest', 'deadline'])], 'page' => ['nullable', 'integer', 'min:1']];
    }

    /**
     * Applies the validated list filters and ordering. `current` is every booking still moving;
     * `history` is every booking in a terminal status.
     */
    public function filter(Builder|Relation $query): Builder|Relation
    {
        $data = $this->validated();
        $sort = $data['sort'] ?? 'newest';
        if ($sort === 'deadline') {
            // The deadline that runs out first leads: the payment window in force (a correction
            // window replaces the original one), else the On-Demand reply deadline. A review pause
            // stops the payment clock, so a paused booking has none. Bookings with no running
            // deadline follow, oldest first. Same rule as `Booking::paymentDeadline()`.
            $deadline = 'CASE WHEN bookings.payment_review_paused_at IS NULL THEN COALESCE(bookings.payment_correction_due_at, bookings.payment_due_at, bookings.response_deadline_at) END';
            $query->orderByRaw("{$deadline} IS NULL")->orderByRaw("{$deadline} ASC");
        }
        // The id tie-break keeps pages stable when two bookings share a creation second.
        $direction = $sort === 'newest' ? 'desc' : 'asc';

        return $query->orderBy('created_at', $direction)->orderBy('id', $direction)
            ->when($data['scope'] ?? null, fn ($q, $scope) => $scope === 'history'
                ? $q->whereIn('status', BookingStatus::terminal())
                : $q->whereNotIn('status', BookingStatus::terminal()))
            ->when($data['status'] ?? null, fn ($q, $value) => $q->where('status', $value))
            ->when($data['booking_type'] ?? null, fn ($q, $value) => $q->where('booking_type', $value))
            ->when($data['exclude_booking_type'] ?? null, fn ($q, $value) => $q->whereNot('booking_type', $value))
            ->when($data['from'] ?? null, fn ($q, $value) => $q->whereDate('created_at', '>=', $value))
            ->when($data['to'] ?? null, fn ($q, $value) => $q->whereDate('created_at', '<=', $value));
    }
}
