<?php

namespace App\Http\Requests\StoreOwner;

use Illuminate\Foundation\Http\FormRequest;

class ViewStoreOwnerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }
}
