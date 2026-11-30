<?php

namespace App\Http\Requests\Admin;

use App\Enums\CreditPurchaseStatus;

/** `from` and `to` filter on when the checkout was started. */
class CreditPurchaseRecordsRequest extends AdminRecordsRequest
{
    protected function sorts(): array
    {
        return ['newest', 'oldest', 'amount', '-amount'];
    }

    protected function filters(): array
    {
        return [
            /** Comma list of credit purchase statuses. */
            'status' => ['sometimes', 'string', 'max:120', self::commaListOf(array_column(CreditPurchaseStatus::cases(), 'value'))],
        ];
    }
}
