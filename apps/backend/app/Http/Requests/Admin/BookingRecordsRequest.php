<?php

namespace App\Http\Requests\Admin;

use App\Enums\BookingStatus;

class BookingRecordsRequest extends AdminRecordsRequest
{
    protected function sorts(): array
    {
        return ['newest', 'oldest'];
    }

    protected function filters(): array
    {
        return [
            /** The shopper's account. */
            'user_id' => ['sometimes', 'integer', 'min:1'],
            /** Comma list of booking statuses. */
            'status' => ['sometimes', 'string', 'max:120', self::commaListOf(array_column(BookingStatus::cases(), 'value'))],
        ];
    }
}
