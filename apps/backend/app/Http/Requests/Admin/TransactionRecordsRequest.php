<?php

namespace App\Http\Requests\Admin;

use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;

class TransactionRecordsRequest extends AdminRecordsRequest
{
    protected function sorts(): array
    {
        return ['newest', 'oldest', 'amount', '-amount'];
    }

    protected function filters(): array
    {
        return [
            /** Comma list of payment statuses. */
            'status' => ['sometimes', 'string', 'max:120', self::commaListOf(array_column(PaymentStatus::cases(), 'value'))],
            /** Comma list of payment purposes. */
            'purpose' => ['sometimes', 'string', 'max:160', self::commaListOf(array_column(PaymentPurpose::cases(), 'value'))],
        ];
    }
}
