<?php

namespace App\Http\Requests\Booking;

use Illuminate\Foundation\Http\FormRequest;

class VerifyClaimRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return ['qr_payload' => ['required', 'string', 'max:200']];
    }
}
