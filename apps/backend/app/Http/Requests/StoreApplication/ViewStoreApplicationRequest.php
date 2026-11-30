<?php

namespace App\Http\Requests\StoreApplication;

use Illuminate\Foundation\Http\FormRequest;

class ViewStoreApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_active === true && $this->user()?->storeOwnerProfile !== null;
    }

    public function rules(): array
    {
        return [];
    }
}
