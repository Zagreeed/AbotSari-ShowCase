<?php

namespace App\Http\Requests\Admin;

use Illuminate\Validation\Rule;

class RatingRecordsRequest extends AdminRecordsRequest
{
    protected function sorts(): array
    {
        return ['newest', 'oldest', 'score', '-score'];
    }

    protected function filters(): array
    {
        return [
            /** The shopper's account that left the rating. */
            'user_id' => ['sometimes', 'integer', 'min:1'],
            /** Comma list of star scores, 1 to 5. */
            'score' => ['sometimes', 'string', 'max:9', self::commaListOf(['1', '2', '3', '4', '5'])],
            /** `shown` to shoppers, or `hidden` from them. */
            'visibility' => ['sometimes', Rule::in(['shown', 'hidden'])],
        ];
    }
}
