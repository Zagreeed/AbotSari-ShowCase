<?php

namespace App\Http\Requests\Booking;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ShopperOperationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
    }

    public function rules(): array
    {
        return [
            'scope' => ['required', Rule::in(['booking.create', 'payment.booking.submit', 'booking.cancel'])],
            'key' => ['required', 'string', 'max:150', 'regex:/^[A-Za-z0-9._:-]+$/'],
        ];
    }
}
