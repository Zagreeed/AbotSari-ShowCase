<?php

namespace App\Http\Requests\Booking;

use Illuminate\Foundation\Http\FormRequest;

final class BookingQrPreviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return ['booking_qr' => ['required', 'string', 'max:255']];
    }
}
