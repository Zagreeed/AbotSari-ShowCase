<?php

namespace App\Http\Requests\Payment;

/** The owner's payment list, which can also be narrowed to one booking (e.g. its returned proofs). */
class StoreOwnerPaymentReferenceIndexRequest extends PaymentReferenceIndexRequest
{
    public function rules(): array
    {
        return [...parent::rules(), 'booking_id' => ['sometimes', 'integer', 'min:1']];
    }
}
