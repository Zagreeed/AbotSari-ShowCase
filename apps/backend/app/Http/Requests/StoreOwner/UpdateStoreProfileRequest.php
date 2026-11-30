<?php

namespace App\Http\Requests\StoreOwner;

use Illuminate\Foundation\Http\FormRequest;

class UpdateStoreProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'address' => ['prohibited'],
            'barangay' => ['prohibited'],
            'city' => ['prohibited'],
            'latitude' => ['prohibited'],
            'longitude' => ['prohibited'],
            'store_owner_profile_id' => ['prohibited'],
            'application_status' => ['prohibited'],
            'listing_status' => ['prohibited'],
        ];
    }
}
